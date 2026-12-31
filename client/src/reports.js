// The list of reports: title, short description and filters of each one.
// The names (students, collection, ...) are the same as in server/services/reportService.js.
import { getToday } from './format.js';

// ---------- Filters that several reports use ----------

const search = {
  name: 'search',
  label: 'Search',
  kind: 'search',
  placeholder: 'Search name, student number or cabin',
};
const cabinType = {
  name: 'type',
  label: 'Cabin type',
  kind: 'select',
  options: [
    ['', 'All cabin types'],
    ['AC', 'AC'],
    ['NON_AC', 'Non-AC'],
  ],
};
const studentStatus = {
  name: 'studentStatus',
  label: 'Students',
  kind: 'select',
  options: [
    ['', 'Active and Inactive students'],
    ['Active', 'Active students'],
    ['Inactive', 'Inactive students'],
  ],
};

// A select in which the text on the screen is the same as the value
const choices = (name, label, all, values) => ({
  name,
  label,
  kind: 'select',
  options: [['', all], ...values.map((value) => [value, value])],
});

// ---------- The reports ----------

export const REPORTS = {
  students: {
    title: 'Student records',
    description: 'All students, with cabin, monthly fee and next due date.',
    filters: [
      search,
      choices('status', 'Status', 'All statuses', ['Active', 'Inactive']),
      cabinType,
    ],
    note: 'Inactive students have no cabin, so a cabin type finds only Active students.',
  },
  collection: {
    title: 'Monthly fee collection',
    description: 'Every payment in one month, totals by method and cabin type, and the amount billed.',
    filters: [
      { name: 'month', label: 'Month', kind: 'month', max: () => getToday().slice(0, 7) },
      search,
      choices('method', 'Payment method', 'All payment methods', [
        'Cash',
        'UPI',
        'Bank Transfer',
        'Other',
      ]),
      cabinType,
    ],
    note:
      '"Collected" is the money received in this month, for any fee. "Billed" is the fees that ' +
      'fall due in this month. The two differ when somebody pays early or late.',
  },
  pending: {
    title: 'Pending fees',
    description: 'Unpaid and part-paid fees that are not overdue yet.',
    filters: [
      search,
      {
        name: 'due',
        label: 'Due',
        kind: 'select',
        options: [
          ['', 'Due today or in the next 7 days'],
          ['all', 'All coming due dates'],
        ],
      },
      cabinType,
      studentStatus,
    ],
  },
  overdue: {
    title: 'Overdue fees',
    description: 'Who is late, by how many days, and their mobile number.',
    filters: [search, cabinType, studentStatus],
  },
  cabins: {
    title: 'Cabin occupancy',
    description: 'Occupied and available cabins, for AC and Non-AC.',
    filters: [
      cabinType,
      choices('status', 'Status', 'All statuses', ['Available', 'Occupied', 'Inactive']),
    ],
  },
  payments: {
    title: 'Student payment history',
    description: 'Every payment of one student, including cancelled ones.',
    filters: [{ name: 'studentId', label: 'Student', kind: 'student' }],
  },
  notifications: {
    title: 'WhatsApp notifications',
    description: 'Reminders by date and status. Real and simulated messages are counted separately.',
    filters: [
      { ...search, placeholder: 'Search name or student number' },
      {
        name: 'kind',
        label: 'Messages',
        kind: 'select',
        options: [
          ['', 'Real and simulated'],
          ['live', 'Real messages'],
          ['test', 'Simulated messages'],
        ],
      },
      choices('status', 'Status', 'All statuses', [
        'Sending',
        'Accepted',
        'Sent',
        'Delivered',
        'Read',
        'Failed',
        'Unknown',
        'Simulated',
      ]),
      { name: 'from', label: 'From', kind: 'date' },
      { name: 'to', label: 'To', kind: 'date' },
    ],
  },
};

// The filters when a report opens. "address" can hold some of them: /reports/overdue?type=AC
export function getFirstFilters(report, address) {
  const values = {};
  for (const { name, kind } of report.filters) {
    values[name] = address.get(name) ?? (kind === 'month' ? getToday().slice(0, 7) : '');
  }
  return values;
}
