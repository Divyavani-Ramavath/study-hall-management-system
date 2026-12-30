// Decides who gets a reminder, and sends it. Used by the daily job and the Reminders page.
import FeeDue from '../models/FeeDue.js';
import Notification from '../models/Notification.js';
import { REMINDER_DAYS } from '../config/reminders.js';
import { buildMessageText, getAllowedNumbers, isLiveMode } from '../config/whatsapp.js';
import { addDays, getDaysBetween, getToday } from './dateService.js';
import { getPaidAmount } from './feeStatus.js';
import { getUnpaidFeesDueBy } from './feeService.js';
import { sendTemplateMessage } from './whatsappService.js';

// Waiting time before the 1st, 2nd and 3rd retry
const RETRY_DELAYS_MS = [1000, 3000, 9000];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const getMode = () => (isLiveMode() ? 'live' : 'test');

// ---------- Who gets a reminder ----------

// The latest reminder day that has been reached, or null if there is none yet.
// 5 days late gives 3. So after days without a running server, only the latest
// missed reminder is sent, not all of them.
export function getReminderDay(dueDate, today) {
  const daysLate = getDaysBetween(dueDate, today);
  const reached = REMINDER_DAYS.filter((day) => day <= daysLate);
  return reached.length > 0 ? Math.max(...reached) : null;
}

// Why this student cannot get messages, or null if they can
export function getBlockedReason(student) {
  if (!student) return 'Student no longer exists';
  if (student.status !== 'Active') return 'Student is inactive';
  if (!student.whatsappConsent) return 'Student has not agreed to WhatsApp messages';

  const allowed = getAllowedNumbers();
  if (isLiveMode() && allowed.length > 0 && !allowed.includes(student.mobileNumber)) {
    return 'Number is not in WHATSAPP_ALLOWED_NUMBERS';
  }
  return null;
}

// Every unpaid fee that has reached a reminder day, with the reason if it is skipped
export async function getReminderPlan(today = getToday()) {
  const fees = await getUnpaidFeesDueBy(today); // never returns paid fees
  const existing = await Notification.find({
    type: 'Automatic',
    mode: getMode(),
    feeDue: { $in: fees.map((fee) => fee._id) },
  });
  const done = new Set(existing.map((item) => `${item.feeDue} ${item.reminderDay}`));

  return fees
    .map((fee) => ({ fee, reminderDay: getReminderDay(fee.dueDate, today) }))
    .filter(({ reminderDay }) => reminderDay !== null)
    .map(({ fee, reminderDay }) => ({
      fee,
      reminderDay,
      skipReason:
        getBlockedReason(fee.student) ??
        (done.has(`${fee.id} ${reminderDay}`) ? `Day ${reminderDay} reminder already created` : null),
    }));
}

// ---------- Sending ----------

// The four values of the template, in the order of {{1}} to {{4}}
function getMessageValues(fee) {
  const remaining = fee.amount - getPaidAmount(fee);
  return [
    fee.student.name.replace(/\s+/g, ' '), // WhatsApp does not accept line breaks in a value
    fee.cabinNumber,
    `₹${remaining.toLocaleString('en-IN')}`,
    fee.dueDate.split('-').reverse().join('/'),
  ];
}

// Reads the fee again from the database, because it may have been paid a moment ago.
// Returns { fee } or { skipReason }.
async function loadFeeToRemind(feeId) {
  const fee = await FeeDue.findById(feeId).populate('student');
  if (!fee) return { skipReason: 'Fee no longer exists' };
  if (getPaidAmount(fee) >= fee.amount) return { skipReason: 'Fee is already fully paid' };

  const skipReason = getBlockedReason(fee.student);
  return skipReason ? { skipReason } : { fee };
}

// Sends a saved notification, with retries for temporary problems only
async function deliver(notification, values, retryDelays) {
  let result;

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    if (attempt > 0) {
      await wait(retryDelays[attempt - 1]);

      // The fee may have been paid, or consent withdrawn, while we were waiting
      const { fee, skipReason } = await loadFeeToRemind(notification.feeDue);
      const reason =
        skipReason ??
        (getMessageValues(fee)[2] !== values[2] ? 'The remaining amount changed' : null);
      if (reason) {
        result = { status: 'Failed', error: `Not sent: ${reason}` };
        break;
      }
    }

    result = await sendTemplateMessage({
      to: notification.mobileNumber,
      values,
      reference: notification.id,
    });
    if (!result.isTemporary) break;
  }

  if (result.messageId) {
    await Notification.updateOne({ _id: notification._id }, { messageId: result.messageId });
  }
  // Only from "Sending": a fast webhook may already have saved "Delivered"
  await Notification.updateOne(
    { _id: notification._id, status: 'Sending' },
    { status: result.status, error: result.error }
  );
}

// Creates and sends one reminder. Returns { notification } or { skipReason }.
async function sendReminder(feeId, { type, reminderDay, scheduledDate }, retryDelays) {
  const { fee, skipReason } = await loadFeeToRemind(feeId);
  if (skipReason) return { skipReason };

  const values = getMessageValues(fee);
  let notification;
  try {
    // Save first. If this reminder exists already, the unique index refuses it here,
    // before anything is sent.
    notification = await Notification.create({
      student: fee.student._id,
      feeDue: fee._id,
      mobileNumber: fee.student.mobileNumber,
      studentName: fee.student.name,
      cabinNumber: fee.cabinNumber,
      remainingAmount: fee.amount - getPaidAmount(fee),
      dueDate: fee.dueDate,
      text: buildMessageText(values),
      type,
      reminderDay,
      scheduledDate,
      mode: getMode(),
      status: isLiveMode() ? 'Sending' : 'Simulated',
    });
  } catch (error) {
    if (error.code === 11000) return { skipReason: 'This reminder was already created' };
    throw error;
  }

  // "mode" was saved with the record: a simulated record is never sent
  if (notification.mode === 'live') await deliver(notification, values, retryDelays);
  return { notification: await Notification.findById(notification._id) };
}

// Sends all automatic reminders for today. Safe to run any number of times.
// Returns how many got each status, for example { Simulated: 3, Skipped: 1 }.
export async function runReminders(today = getToday(), retryDelays = RETRY_DELAYS_MS) {
  // "Sending" for more than 10 minutes means that the server stopped halfway.
  // We do not know if the message was sent, so do not send it again.
  await Notification.updateMany(
    { status: 'Sending', createdAt: { $lt: new Date(Date.now() - 10 * 60 * 1000) } },
    { status: 'Unknown', error: 'The server stopped while sending' }
  );

  const counts = {};
  const count = (name) => {
    counts[name] = (counts[name] ?? 0) + 1;
  };

  for (const { fee, reminderDay, skipReason } of await getReminderPlan(today)) {
    if (skipReason) {
      count('Skipped');
      continue;
    }

    try {
      const details = {
        type: 'Automatic',
        reminderDay,
        scheduledDate: addDays(fee.dueDate, reminderDay),
      };
      const { notification } = await sendReminder(fee._id, details, retryDelays);
      count(notification ? notification.status : 'Skipped');
    } catch (error) {
      // One problem must not stop the reminders of the others
      console.error(`Reminder for fee ${fee.id} did not work: ${error.message}`);
      count('Failed');
    }
  }

  return counts;
}

// One reminder, sent by the admin with a button
export async function sendManualReminder(feeId, today = getToday(), retryDelays = RETRY_DELAYS_MS) {
  const details = { type: 'Manual', reminderDay: null, scheduledDate: today };
  return sendReminder(feeId, details, retryDelays);
}
