// Small helpers that turn data into text for the screen.
const rupees = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

// 1500 -> "₹1,500"
export function formatRupees(amount) {
  return rupees.format(amount);
}

export const TYPE_LABELS = { AC: 'AC', NON_AC: 'Non-AC' };

// "2026-01-31" -> "31/01/2026". Only the text is rearranged, so the day cannot shift.
export function formatDate(date) {
  return date.split('-').reverse().join('/');
}

// Today's date in India as "2026-01-31", the form that date inputs use
export function getToday() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

// "Partially Paid" -> "badge partially-paid", the CSS classes for the coloured label
export function badgeClass(status) {
  return `badge ${status.toLowerCase().replace(' ', '-')}`;
}

const dateTime = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

// A moment in time, such as createdAt -> "31/01/2026, 10:00" in India
export function formatDateTime(moment) {
  return dateTime.format(new Date(moment));
}

// "2026-01" -> "Jan 2026"
export function formatMonth(month) {
  const [year, number] = month.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    year: 'numeric',
  }).format(Date.UTC(year, number - 1, 1));
}
