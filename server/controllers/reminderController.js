// Shows today's reminders, sends them, and lists the reminder history.
import mongoose from 'mongoose';
import FeeDue from '../models/FeeDue.js';
import Notification from '../models/Notification.js';
import { getAllowedNumbers, isLiveMode } from '../config/whatsapp.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getToday } from '../services/dateService.js';
import { getPaidAmount } from '../services/feeStatus.js';
import { getPagePosition, readPage } from '../services/inputHelpers.js';
import { getNotificationFilter } from '../services/listFilters.js';
import { getReminderPlan, runReminders, sendManualReminder } from '../services/reminderService.js';

// ---------- Helpers ----------

// Turns a database notification into what the browser receives
function formatNotification(notification) {
  return {
    id: notification.id,
    studentId: String(notification.student),
    studentName: notification.studentName,
    mobileNumber: notification.mobileNumber,
    cabinNumber: notification.cabinNumber,
    remainingAmount: notification.remainingAmount,
    dueDate: notification.dueDate,
    text: notification.text,
    type: notification.type,
    reminderDay: notification.reminderDay,
    scheduledDate: notification.scheduledDate,
    status: notification.status,
    error: notification.error,
    createdAt: notification.createdAt,
  };
}

// ---------- Routes ----------

// GET /api/notifications?search=ravi&status=Failed&from=2026-01-01&to=2026-01-31&page=1&limit=10
// Also: ?studentId=... for the history of one student
export async function listNotifications(req, res) {
  const { page: requestedPage, limit } = readPage(req.query);
  const filter = await getNotificationFilter(req.query);

  const total = await Notification.countDocuments(filter);
  const { page, totalPages, skip } = getPagePosition(requestedPage, limit, total);

  const notifications = await Notification.find(filter)
    .sort({ createdAt: -1, _id: -1 }) // newest first
    .skip(skip)
    .limit(limit);

  res.json({ notifications: notifications.map(formatNotification), total, page, totalPages });
}

// GET /api/reminders/preview
export async function previewReminders(req, res) {
  const plan = await getReminderPlan();

  const items = plan.map(({ fee, reminderDay, skipReason }) => ({
    feeId: fee.id,
    studentId: fee.student?.id ?? null,
    studentName: fee.student?.name ?? 'Unknown student',
    mobileNumber: fee.student?.mobileNumber ?? '',
    cabinNumber: fee.cabinNumber,
    remainingAmount: fee.amount - getPaidAmount(fee),
    dueDate: fee.dueDate,
    reminderDay,
    skipReason,
  }));

  res.json({
    mode: isLiveMode() ? 'live' : 'test',
    allowedNumbers: isLiveMode() ? getAllowedNumbers().length : 0,
    date: getToday(),
    toSend: items.filter((item) => !item.skipReason),
    skipped: items.filter((item) => item.skipReason),
  });
}

// POST /api/reminders/run
export async function runTodaysReminders(req, res) {
  res.json({ counts: await runReminders() });
}

// POST /api/fees/:id/remind
export async function remindFee(req, res) {
  const { id } = req.params;
  if (!mongoose.isObjectIdOrHexString(id)) throw httpError(400, 'Invalid fee id');
  if (!(await FeeDue.exists({ _id: id }))) throw httpError(404, 'Fee not found');

  const { notification, skipReason } = await sendManualReminder(id);
  if (skipReason === 'This reminder was already created') {
    throw httpError(409, 'A reminder was already sent by hand for this fee today');
  }
  if (skipReason) throw httpError(409, skipReason);

  res.status(201).json(formatNotification(notification));
}
