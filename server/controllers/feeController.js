// Lists fees, shows totals, and records or cancels payments.
import mongoose from 'mongoose';
import FeeDue, { PAYMENT_METHODS } from '../models/FeeDue.js';
import Student from '../models/Student.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { addDays, getToday, isValidDate } from '../services/dateService.js';
import {
  FEE_STATUSES,
  getFeeStatus,
  getPaidAmount,
  getStatusConditions,
  IS_UNPAID,
  PAID_AMOUNT,
} from '../services/feeStatus.js';
import { getBlockedReason } from '../services/reminderService.js';
import { cancelPayment, recordPayment } from '../services/feeService.js';
import { readPositiveNumber, readSearch, readText } from '../services/inputHelpers.js';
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

// Adds up the money left to pay: overdue, and pending (not overdue yet)
async function getUnpaidTotals(filter, today) {
  const remaining = { $subtract: ['$amount', PAID_AMOUNT] };
  const isOverdue = { $lt: ['$dueDate', today] };

  const [totals] = await FeeDue.aggregate([
    { $match: { ...filter, ...IS_UNPAID } },
    {
      $group: {
        _id: null,
        overdue: { $sum: { $cond: [isOverdue, remaining, 0] } },
        pending: { $sum: { $cond: [isOverdue, 0, remaining] } },
      },
    },
  ]);

  return { totalPending: totals?.pending ?? 0, totalOverdue: totals?.overdue ?? 0 };
}

// ---------- Routes ----------

// GET /api/fees?search=ravi&status=Overdue&dueMonth=2026-01&dueSoon=true&page=1&limit=10
export async function listFees(req, res) {
  const { status = '', dueMonth = '', dueSoon = '' } = req.query;
  const requestedPage = readPositiveNumber(req.query.page ?? '1', 'Page');
  const limit = Math.min(readPositiveNumber(req.query.limit ?? '10', 'Limit'), 100);
  const search = readSearch(req.query.search);
  const today = getToday();

  // All conditions in this list must match
  const conditions = [];

  if (status !== '') {
    if (!FEE_STATUSES.includes(status)) {
      throw httpError(400, `Status must be one of: ${FEE_STATUSES.join(', ')}`);
    }
    conditions.push(...getStatusConditions(status, today));
  }
  if (dueMonth !== '') {
    if (!isValidDate(`${dueMonth}-01`)) throw httpError(400, 'Due month must look like 2026-01');
    conditions.push({ dueDate: { $gte: `${dueMonth}-01`, $lte: `${dueMonth}-31` } });
  }
  if (!['', 'true', 'false'].includes(dueSoon)) throw httpError(400, 'dueSoon must be true or false');
  if (dueSoon === 'true') {
    conditions.push({ dueDate: { $gte: today, $lte: addDays(today, 7) } });
  }
  if (search) {
    const studentIds = await Student.find({
      $or: [{ name: search }, { studentNumber: search }],
    }).distinct('_id');
    conditions.push({ $or: [{ student: { $in: studentIds } }, { cabinNumber: search }] });
  }

  const filter = conditions.length > 0 ? { $and: conditions } : {};
  const total = await FeeDue.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);

  const fees = await FeeDue.find(filter)
    .sort({ dueDate: -1, _id: 1 }) // newest due date first
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('student');

  res.json({ fees: fees.map((fee) => formatFee(fee, today)), total, page, totalPages });
}

// GET /api/fees/summary
export async function getFeeSummary(req, res) {
  const today = getToday();
  const month = today.slice(0, 7); // "2026-01"

  const [totals, [collected]] = await Promise.all([
    getUnpaidTotals({}, today),
    FeeDue.aggregate([
      { $unwind: '$payments' }, // one row for each payment
      {
        $match: {
          'payments.cancelled': false,
          'payments.date': { $gte: `${month}-01`, $lte: `${month}-31` },
        },
      },
      { $group: { _id: null, amount: { $sum: '$payments.amount' } } },
    ]),
  ]);

  res.json({ ...totals, collectedThisMonth: collected?.amount ?? 0 });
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
