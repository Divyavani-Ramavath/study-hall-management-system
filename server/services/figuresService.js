// Adds up the money and counts the students. The Fees page, the dashboard and the
// reports all use these functions, so the same figure is the same everywhere.
// Everything here only reads from the database.
import FeeDue from '../models/FeeDue.js';
import Student from '../models/Student.js';
import {
  getNotOverdueConditions,
  getStatusConditions,
  IS_UNPAID,
  isDueSoon,
  PAID_AMOUNT,
  REMAINING_AMOUNT,
} from './feeStatus.js';

// ---------- Fees (by due date) ----------

// Adds up all fees that match the filter
export async function getFeeTotals(filter) {
  const [totals] = await FeeDue.aggregate([
    { $match: filter },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        students: { $addToSet: '$student' }, // each student once
        amount: { $sum: '$amount' },
        paid: { $sum: PAID_AMOUNT },
        remaining: { $sum: REMAINING_AMOUNT },
      },
    },
  ]);

  if (!totals) return { count: 0, students: 0, amount: 0, paid: 0, remaining: 0 };
  const { count, students, amount, paid, remaining } = totals;
  return { count, students: students.length, amount, paid, remaining };
}

// Money left to pay: overdue, and pending (not overdue yet)
export async function getUnpaidTotals(filter, today) {
  const [overdue, pending] = await Promise.all([
    getFeeTotals({ $and: [filter, ...getStatusConditions('Overdue', today)] }),
    getFeeTotals({ $and: [filter, ...getNotOverdueConditions(today)] }),
  ]);

  return { totalPending: pending.remaining, totalOverdue: overdue.remaining };
}

// The same overdue conditions, split into Active and Inactive students
export async function getOverdueSplit(conditions) {
  const inactiveIds = await Student.find({ status: 'Inactive' }).distinct('_id');
  const [total, inactive] = await Promise.all([
    getFeeTotals({ $and: conditions }),
    getFeeTotals({ $and: [...conditions, { student: { $in: inactiveIds } }] }),
  ]);

  return {
    ...total,
    remainingInactive: inactive.remaining,
    remainingActive: total.remaining - inactive.remaining,
  };
}

// ---------- Payments (by payment date) ----------

// Adds up payments from one date to another, both included: either the received ones,
// or (with cancelled = true) only the cancelled ones. The two are never mixed.
// groupBy makes one total for each value, for example each payment method.
async function sumPayments(
  { from, to, feeFilter = {}, method = '' },
  { groupBy = null, cancelled = false } = {}
) {
  const date = { $gte: from, $lte: to };
  const payment = { cancelled, ...(method && { method }) };

  return FeeDue.aggregate([
    // $elemMatch: one and the same payment must match everything
    { $match: { $and: [feeFilter, { payments: { $elemMatch: { date, ...payment } } }] } },
    { $unwind: '$payments' }, // one row for each payment
    {
      $match: {
        'payments.date': date,
        'payments.cancelled': cancelled,
        ...(method && { 'payments.method': method }),
      },
    },
    { $group: { _id: groupBy, amount: { $sum: '$payments.amount' } } },
  ]);
}

// One total: await getCollected({ from: '2026-01-01', to: '2026-01-31' })
export async function getCollected(options) {
  const [total] = await sumPayments(options);
  return total?.amount ?? 0;
}

// Payments that were cancelled. Shown separately, never part of the money collected.
export async function getCancelledTotal(options) {
  const [total] = await sumPayments(options, { cancelled: true });
  return total?.amount ?? 0;
}

// What each value of groupBy can be used for
const GROUP_FIELDS = {
  month: { $substrBytes: ['$payments.date', 0, 7] }, // "2026-01-31" -> "2026-01"
  method: '$payments.method',
  type: '$cabinType',
};

// Several totals: { Cash: 1500, UPI: 3000 }. A value without payments is missing.
export async function getCollectedBy(name, options) {
  const groups = await sumPayments(options, { groupBy: GROUP_FIELDS[name] });
  return Object.fromEntries(groups.map((group) => [group._id, group.amount]));
}

// ---------- Students ----------

export const STUDENT_GROUPS = ['Paid', 'Pending', 'Overdue'];

// Puts every Active student in exactly one group. Returns the ids of each group.
//   Overdue: at least one overdue fee
//   Pending: not overdue, but an unpaid or part-paid fee due today or in the next 7 days
//   Paid:    everyone else
export async function getStudentGroups(today) {
  const activeIds = await Student.find({ status: 'Active' }).distinct('_id');
  const ofActive = { student: { $in: activeIds } };

  const [withOverdue, withDueSoon] = await Promise.all([
    FeeDue.distinct('student', { $and: [ofActive, ...getStatusConditions('Overdue', today)] }),
    FeeDue.distinct('student', { $and: [ofActive, IS_UNPAID, isDueSoon(today)] }),
  ]);
  const overdue = new Set(withOverdue.map(String));
  const dueSoon = new Set(withDueSoon.map(String));

  // Each id goes into one list only, so the three groups always add up to all Active students
  const groups = { Paid: [], Pending: [], Overdue: [] };
  for (const id of activeIds) {
    if (overdue.has(String(id))) groups.Overdue.push(id);
    else if (dueSoon.has(String(id))) groups.Pending.push(id);
    else groups.Paid.push(id);
  }
  return groups;
}
