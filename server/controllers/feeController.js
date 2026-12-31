// Lists fees, shows totals, and records or cancels payments.
import mongoose from 'mongoose';
import FeeDue, { PAYMENT_METHODS } from '../models/FeeDue.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getMonthRange, getToday, isValidDate } from '../services/dateService.js';
import {
  FEE_STATUSES,
  getFeeStatus,
  getPaidAmount,
  getStatusConditions,
  isDueSoon,
} from '../services/feeStatus.js';
import { getBlockedReason } from '../services/reminderService.js';
import { cancelPayment, recordPayment } from '../services/feeService.js';
import { getCollected, getUnpaidTotals } from '../services/figuresService.js';
import {
  getPagePosition,
  readChoice,
  readMonth,
  readPage,
  readText,
} from '../services/inputHelpers.js';
import { getFeeSearchConditions, matchAll } from '../services/listFilters.js';
import { findStudent } from './studentController.js';

// ---------- Helpers ----------

// Turns a database fee (with its student filled in) into what the browser receives
function formatFee(fee, today) {
  const paid = getPaidAmount(fee);

  return {
    id: fee.id,
    student: {
      id: fee.student.id,
      name: fee.student.name,
      studentNumber: fee.student.studentNumber,
    },
    // Why no reminder can be sent to this student, or null
    reminderBlockedReason: getBlockedReason(fee.student),
    dueDate: fee.dueDate,
    cabinNumber: fee.cabinNumber,
    cabinType: fee.cabinType,
    amount: fee.amount,
    paid,
    remaining: fee.amount - paid,
    status: getFeeStatus(fee, today),
    payments: fee.payments.map((payment) => ({
      id: payment.id,
      amount: payment.amount,
      date: payment.date,
      method: payment.method,
      note: payment.note,
      cancelled: payment.cancelled,
      cancelReason: payment.cancelReason,
      cancelledOn: payment.cancelledOn,
    })),
  };
}

function checkId(id, label) {
  if (!mongoose.isObjectIdOrHexString(id)) throw httpError(400, `Invalid ${label} id`);
}

function readPaymentInput(body) {
  const { amount, date, method, note = '', requestId } = body ?? {};

  if (!Number.isInteger(amount) || amount < 1) {
    throw httpError(400, 'Amount must be in whole rupees, 1 or more');
  }
  if (!isValidDate(date)) throw httpError(400, 'Payment date must be a real date (YYYY-MM-DD)');
  if (date > getToday()) throw httpError(400, 'Payment date cannot be in the future');
  if (!PAYMENT_METHODS.includes(method)) {
    throw httpError(400, `Method must be one of: ${PAYMENT_METHODS.join(', ')}`);
  }
  if (typeof note !== 'string' || note.trim().length > 200) {
    throw httpError(400, 'Note must be text of at most 200 characters');
  }

  return { amount, date, method, note: note.trim(), requestId: readText(requestId, 'requestId', 100) };
}

// ---------- Routes ----------

// GET /api/fees?search=ravi&status=Overdue&dueMonth=2026-01&dueSoon=true&page=1&limit=10
export async function listFees(req, res) {
  const { dueMonth = '', dueSoon = '' } = req.query;
  const { page: requestedPage, limit } = readPage(req.query);
  const status = readChoice(req.query.status, FEE_STATUSES, 'Status');
  const today = getToday();

  // All conditions in this list must match
  const conditions = await getFeeSearchConditions(req.query.search);

  if (status) conditions.push(...getStatusConditions(status, today));
  if (dueMonth !== '') {
    const { from, to } = getMonthRange(readMonth(dueMonth, 'Due month'));
    conditions.push({ dueDate: { $gte: from, $lte: to } });
  }
  if (!['', 'true', 'false'].includes(dueSoon)) throw httpError(400, 'dueSoon must be true or false');
  if (dueSoon === 'true') conditions.push(isDueSoon(today));

  const filter = matchAll(conditions);
  const total = await FeeDue.countDocuments(filter);
  const { page, totalPages, skip } = getPagePosition(requestedPage, limit, total);

  const fees = await FeeDue.find(filter)
    .sort({ dueDate: -1, _id: 1 }) // newest due date first
    .skip(skip)
    .limit(limit)
    .populate('student');

  res.json({ fees: fees.map((fee) => formatFee(fee, today)), total, page, totalPages });
}

// GET /api/fees/summary
export async function getFeeSummary(req, res) {
  const today = getToday();
  const [totals, collectedThisMonth] = await Promise.all([
    getUnpaidTotals({}, today),
    getCollected(getMonthRange(today.slice(0, 7))),
  ]);

  res.json({ ...totals, collectedThisMonth });
}

// GET /api/students/:id/fees
export async function listStudentFees(req, res) {
  const student = await findStudent(req.params.id);
  const today = getToday();

  const [fees, totals] = await Promise.all([
    FeeDue.find({ student: student._id }).sort({ dueDate: -1 }).populate('student'),
    getUnpaidTotals({ student: student._id }, today),
  ]);

  res.json({ fees: fees.map((fee) => formatFee(fee, today)), ...totals });
}

// POST /api/fees/:id/payments
export async function addPayment(req, res) {
  checkId(req.params.id, 'fee');
  const fee = await recordPayment(req.params.id, readPaymentInput(req.body));
  res.status(201).json(formatFee(await fee.populate('student'), getToday()));
}

// POST /api/fees/:id/payments/:paymentId/cancel
export async function cancelFeePayment(req, res) {
  checkId(req.params.id, 'fee');
  checkId(req.params.paymentId, 'payment');
  const reason = readText(req.body?.reason, 'Reason', 200);

  const fee = await cancelPayment(req.params.id, req.params.paymentId, reason);
  res.json(formatFee(await fee.populate('student'), getToday()));
}
