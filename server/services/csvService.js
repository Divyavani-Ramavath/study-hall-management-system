// Turns a report into a CSV file that opens correctly in Excel.

// Excel runs text that starts with one of these as a formula. A student name such as
// "=HYPERLINK(...)" could then do harm on the computer of whoever opens the file.
const LOOKS_LIKE_FORMULA = /^\s*[=+\-@＝＋－＠]|^[\t\r\n]/;

// Excel changes some text without asking: "007" becomes 7, cabin "1-2" becomes 1 February,
// and long numbers lose digits
const MONTH =
  '(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|' +
  'sep(tember)?|oct(ober)?|nov(ember)?|dec(ember)?)';
const WOULD_BE_CHANGED = new RegExp(
  `^\\s*(0\\d|\\d+\\s*[-/.:]\\s*\\d|\\d+e\\d|\\d{12}|${MONTH}[-/ .]*\\d|\\d+[-/ ]*${MONTH}\\b)`,
  'i'
);

// An apostrophe in front makes Excel keep the text as it is
function protectText(text) {
  return LOOKS_LIKE_FORMULA.test(text) || WOULD_BE_CHANGED.test(text) ? `'${text}` : text;
}

// Date and time in India: "2026-01-31 10:05". "sv-SE" is used only because it writes it this way.
const moment = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'short',
  timeStyle: 'short',
});

function formatCell(value, type) {
  if (value === null || value === undefined) return '';

  switch (type) {
    case 'rupees': // plain numbers, so that Excel can add them up. The ₹ is in the heading.
    case 'number':
      return String(value);
    case 'date': // Excel understands year-month-day in every country's settings
      return value;
    case 'moment':
      return moment.format(value);
    case 'mobile':
      // "+919876543210" would become 9.19877E+11. The space keeps it as text.
      return value.replace(/^\+91(\d{5})(\d{5})$/, '$1 $2');
    default:
      return protectText(String(value));
  }
}

function formatHeading({ label, type }) {
  if (type === 'rupees') return `${label} (₹)`;
  if (type === 'mobile') return `${label} (+91)`;
  return label;
}

// Text with a comma, quote or line break needs quotes around it. Quotes inside are doubled.
function quote(text) {
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// The rows first, then an empty line and the totals
export function toCsv({ columns, totals }, rows) {
  const lines = [
    columns.map(formatHeading),
    ...rows.map((row) => columns.map(({ key, type }) => formatCell(row[key], type))),
    [],
    ...totals.flatMap(({ title, items }) => [
      ...(title ? [[title]] : []),
      ...items.map((item) => [formatHeading(item), formatCell(item.value, item.type)]),
    ]),
  ];

  // "\uFEFF" is an invisible mark. It tells Excel that the file is UTF-8,
  // which ₹ and names in Indian languages need.
  return `\uFEFF${lines.map((cells) => cells.map(quote).join(',')).join('\r\n')}\r\n`;
}
