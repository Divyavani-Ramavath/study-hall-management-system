// Collects everything the dashboard shows. It only reads, and it does no calculations
// of its own: every figure comes from the same functions as the Fees page and the reports.
import Cabin from '../models/Cabin.js';
import Notification from '../models/Notification.js';
import Student from '../models/Student.js';
import { getLastMonths, getMonthRange } from './dateService.js';
import { getStatusConditions, IS_UNPAID, isDueSoon } from './feeStatus.js';
import {
  getCollectedBy,
  getFeeTotals,
  getOverdueSplit,
  getStudentGroups,
} from './figuresService.js';
import { matchAll } from './listFilters.js';
import { countCabins, getCabinOccupants } from './occupancyService.js';
import { findFees, formatFeeRow, formatNotificationRow } from './reportService.js';

const LIST_LENGTH = 5; // rows in each short list
const CHART_MONTHS = 6;

export async function getDashboard(today) {
  const months = getLastMonths(today, CHART_MONTHS);
  const overdue = getStatusConditions('Overdue', today);
  const dueToday = [IS_UNPAID, { dueDate: today }];
  const hasProblem = { status: { $in: ['Failed', 'Unknown'] } };
  const isWithoutFees = { status: 'Active', feesTrackedFrom: null };

  // All questions to the database at the same time
  const [
    groups,
    withoutFees,
    collected,
    overdueTotals,
    dueSoonTotals,
    dueTodayTotals,
    cabins,
    occupants,
    dueTodayFees,
    overdueFees,
    problemTotal,
    problems,
  ] = await Promise.all([
    getStudentGroups(today),
    Student.countDocuments(isWithoutFees),
    getCollectedBy('month', {
      from: getMonthRange(months[0]).from,
      to: getMonthRange(months.at(-1)).to,
    }),
    getOverdueSplit(overdue),
    getFeeTotals(matchAll([IS_UNPAID, isDueSoon(today)])),
    getFeeTotals(matchAll(dueToday)),
    Cabin.find(),
    getCabinOccupants(),
    findFees(dueToday).limit(LIST_LENGTH),
    findFees(overdue).limit(LIST_LENGTH), // the oldest due date first
    Notification.countDocuments(hasProblem),
    Notification.find(hasProblem).sort({ createdAt: -1, _id: -1 }).limit(LIST_LENGTH),
  ]);

  const toRow = (fee) => formatFeeRow(fee, today);
  // A month without payments is missing in "collected", so it becomes 0
  const collectedByMonth = months.map((month) => ({ month, amount: collected[month] ?? 0 }));

  return {
    today,
    students: {
      total: groups.Paid.length + groups.Pending.length + groups.Overdue.length,
      paid: groups.Paid.length,
      pending: groups.Pending.length,
      overdue: groups.Overdue.length,
      withoutFees, // Active, but "Track fees from" is not chosen yet
    },
    collectedByMonth,
    collectedThisMonth: collectedByMonth.at(-1).amount,
    overdue: {
      total: overdueTotals.remaining,
      active: overdueTotals.remainingActive,
      inactive: overdueTotals.remainingInactive,
    },
    dueSoon: dueSoonTotals.remaining,
    cabins: countCabins(cabins, occupants),
    dueToday: { total: dueTodayTotals.count, rows: dueTodayFees.map(toRow) },
    longestOverdue: { total: overdueTotals.count, rows: overdueFees.map(toRow) },
    reminderProblems: { total: problemTotal, rows: problems.map(formatNotificationRow) },
  };
}
