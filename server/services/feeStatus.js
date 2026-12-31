// The rules for how much is paid and which status a fee has.
// The status is never stored. It depends on today's date, so a stored one would go out of date.
import { addDays } from './dateService.js';

export const FEE_STATUSES = ['Paid', 'Overdue', 'Partially Paid', 'Pending'];

// "Due soon" means due today or in the next 7 days
const DUE_SOON_DAYS = 7;

// Cancelled payments stay in the list but do not count
export function getPaidAmount(fee) {
  return fee.payments
    .filter((payment) => !payment.cancelled)
    .reduce((sum, payment) => sum + payment.amount, 0);
}

export function getFeeStatus(fee, today) {
  const paid = getPaidAmount(fee);

  if (paid >= fee.amount) return 'Paid';
  if (fee.dueDate < today) return 'Overdue'; // on the due date itself it is not overdue yet
  return paid > 0 ? 'Partially Paid' : 'Pending';
}

// ---------- The same rules in MongoDB's language, for searching in the database ----------

// Adds up the payments that are not cancelled
export const PAID_AMOUNT = {
  $sum: {
    $map: {
      input: {
        $filter: { input: '$payments', as: 'payment', cond: { $eq: ['$$payment.cancelled', false] } },
      },
      as: 'payment',
      in: '$$payment.amount',
    },
  },
};

export const REMAINING_AMOUNT = { $subtract: ['$amount', PAID_AMOUNT] };
export const IS_UNPAID = { $expr: { $lt: [PAID_AMOUNT, '$amount'] } };
export const NOTHING_PAID = { $expr: { $eq: [PAID_AMOUNT, 0] } };

// Returns the database conditions that find fees with this status
export function getStatusConditions(status, today) {
  switch (status) {
    case 'Paid':
      return [{ $expr: { $gte: [PAID_AMOUNT, '$amount'] } }];
    case 'Overdue':
      return [IS_UNPAID, { dueDate: { $lt: today } }];
    case 'Partially Paid':
      return [IS_UNPAID, { dueDate: { $gte: today } }, { $expr: { $gt: [PAID_AMOUNT, 0] } }];
    default: // Pending
      return [IS_UNPAID, { dueDate: { $gte: today } }, NOTHING_PAID];
  }
}

export function isDueSoon(today) {
  return { dueDate: { $gte: today, $lte: addDays(today, DUE_SOON_DAYS) } };
}

// Money left to pay, but not overdue: "Pending" and "Partially Paid" together
export function getNotOverdueConditions(today) {
  return [IS_UNPAID, { dueDate: { $gte: today } }];
}
