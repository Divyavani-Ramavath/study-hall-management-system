// Shows today's reminders, sends them, and lists the reminder history.
import mongoose from 'mongoose';
import FeeDue from '../models/FeeDue.js';
import Notification, { NOTIFICATION_STATUSES } from '../models/Notification.js';
import Student from '../models/Student.js';
import { getAllowedNumbers, isLiveMode } from '../config/whatsapp.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getToday, isValidDate } from '../services/dateService.js';
import { getPaidAmount } from '../services/feeStatus.js';
import { readPositiveNumber, readSearch } from '../services/inputHelpers.js';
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

function readDate(value, label) {
  if (!isValidDate(value)) throw httpError(400, `${label} must be a real date (YYYY-MM-DD)`);
  return value;
}

// ---------- Routes ----------

// GET /api/notifications?search=ravi&status=Failed&from=2026-01-01&to=2026-01-31&page=1&limit=10
// Also: ?studentId=... for the history of one student
export async function listNotifications(req, res) {
  const { status = '', from = '', to = '', studentId = '' } = req.query;
  const requestedPage = readPositiveNumber(req.query.page ?? '1', 'Page');
  const limit = Math.min(readPositiveNumber(req.query.limit ?? '10', 'Limit'), 100);
  const search = readSearch(req.query.search);
  const filter = {};

  if (status !== '') {
    if (!NOTIFICATION_STATUSES.includes(status)) {
      throw httpError(400, `Status must be one of: ${NOTIFICATION_STATUSES.join(', ')}`);
    }
    filter.status = status;
  }
  if (studentId !== '') {
    if (!mongoose.isObjectIdOrHexString(studentId)) throw httpError(400, 'Invalid student id');
    filter.student = studentId;
  }
  // createdAt is a moment in time, so say which moment a day starts and ends in India (+05:30)
  if (from !== '' || to !== '') filter.createdAt = {};
  if (from !== '') filter.createdAt.$gte = new Date(`${readDate(from, 'From')}T00:00:00+05:30`);
  if (to !== '') filter.createdAt.$lte = new Date(`${readDate(to, 'To')}T23:59:59.999+05:30`);
  if (search) {
    const studentIds = await Student.find({ studentNumber: search }).distinct('_id');
    filter.$or = [{ studentName: search }, { student: { $in: studentIds } }];
  }

  const total = await Notification.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);

  const notifications = await Notification.find(filter)
    .sort({ createdAt: -1, _id: -1 }) // newest first
    .skip((page - 1) * limit)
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
