// Calendar date helpers. Dates are plain text such as "2026-01-31" (year-month-day).
// Text has no time or time zone in it, so a date can never shift by a day.
// Text dates in this format can also be compared with < and >.
import { FIRST_FEE_DUE } from '../config/fees.js';

// How many months after joining the first fee is due
const FIRST_DUE_MONTH = FIRST_FEE_DUE === 'JOINING_DATE' ? 0 : 1;

// Today's date in India, wherever the server is running
export function getToday() {
  // "en-CA" is used only because it writes dates as year-month-day
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

// The current hour in India, 0 to 23
export function getCurrentHour() {
  const options = { timeZone: 'Asia/Kolkata', hour: 'numeric', hourCycle: 'h23' };
  return Number(new Intl.DateTimeFormat('en-GB', options).format(new Date()));
}

// month is 1 to 12. Day 0 of the next month is the last day of this month.
function getDaysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// True for real dates from 2000 to 2100. "2026-02-30" is not a real date.
export function isValidDate(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;

  const [year, month, day] = text.split('-').map(Number);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return false;
  return day >= 1 && day <= getDaysInMonth(year, month);
}

// The due date that falls a number of months after the joining date.
// It is the same day of the month, or the last day if that month is shorter:
// joining on 2026-01-31 gives 2026-02-28 (1 month), then 2026-03-31 (2 months).
// Always count from the joining date, not from the previous due date.
// Otherwise the 31st would become the 28th in February and stay there.
export function getDueDate(joiningDate, monthsAfterJoining) {
  const [joinYear, joinMonth, joinDay] = joiningDate.split('-').map(Number);

  const monthIndex = joinMonth - 1 + monthsAfterJoining; // 0 = January of the joining year
  const year = joinYear + Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  const day = Math.min(joinDay, getDaysInMonth(year, month));

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// "2026-01-31" and 7 -> "2026-02-07"
export function addDays(date, days) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// "2026-01-31" to "2026-02-03" is 3 days
export function getDaysBetween(from, to) {
  return Math.round((Date.parse(to) - Date.parse(from)) / (24 * 60 * 60 * 1000));
}

// The first due date that is on or after the given date
export function getNextDueDate(joiningDate, from = getToday(), firstMonth = FIRST_DUE_MONTH) {
  const [joinYear, joinMonth] = joiningDate.split('-').map(Number);
  const [year, month] = from.split('-').map(Number);

  // Start with the due date in the same month as "from", but not before the first fee
  const months = Math.max(firstMonth, (year - joinYear) * 12 + (month - joinMonth));
  const dueDate = getDueDate(joiningDate, months);

  // If that due date is before "from", take next month's
  return dueDate >= from ? dueDate : getDueDate(joiningDate, months + 1);
}

// Every due date from trackedFrom up to today, plus the next one after today
export function getDueDatesToCreate(
  joiningDate,
  trackedFrom,
  today = getToday(),
  firstMonth = FIRST_DUE_MONTH
) {
  const dates = [];
  let dueDate = getNextDueDate(joiningDate, trackedFrom, firstMonth);

  while (dueDate <= today) {
    dates.push(dueDate);
    dueDate = getNextDueDate(joiningDate, addDays(dueDate, 1), firstMonth);
  }

  return [...dates, dueDate];
}

// The next due date of a student, or null if they are Inactive.
// Fees are not created before feesTrackedFrom, so the next due date is not before it either.
export function getStudentNextDueDate({ status, joiningDate, feesTrackedFrom }, today = getToday()) {
  if (status === 'Inactive') return null;
  return getNextDueDate(joiningDate, feesTrackedFrom > today ? feesTrackedFrom : today);
}

// ---------- Months, written as "2026-01" ----------

// The first and last date of a month. No month is longer than 31 days, and dates are
// compared as text, so "2026-02-31" is a safe end for February too.
export function getMonthRange(month) {
  return { from: `${month}-01`, to: `${month}-31` };
}

// "2026-02-10" and 3 -> ["2025-12", "2026-01", "2026-02"]
export function getLastMonths(today, count) {
  const [year, month] = today.split('-').map(Number);

  return Array.from({ length: count }, (_, index) =>
    new Date(Date.UTC(year, month - count + index, 1)).toISOString().slice(0, 7)
  );
}
