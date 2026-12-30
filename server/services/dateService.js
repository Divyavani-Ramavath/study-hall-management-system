// Calendar date helpers. Dates are plain text such as "2026-01-31" (year-month-day).
// Text has no time or time zone in it, so a date can never shift by a day.
// Text dates in this format can also be compared with < and >.

// Today's date in India, wherever the server is running
export function getToday() {
  // "en-CA" is used only because it writes dates as year-month-day
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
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

// The first due date after the joining date that is today or later
export function getNextDueDate(joiningDate, today = getToday()) {
  const [joinYear, joinMonth] = joiningDate.split('-').map(Number);
  const [year, month] = today.split('-').map(Number);

  // Start with this month's due date, but never earlier than 1 month after joining
  const months = Math.max(1, (year - joinYear) * 12 + (month - joinMonth));
  const dueDate = getDueDate(joiningDate, months);

  // If this month's due date has passed, take next month's
  return dueDate >= today ? dueDate : getDueDate(joiningDate, months + 1);
}
