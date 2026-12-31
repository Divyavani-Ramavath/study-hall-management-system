// The seven reports. Each one is a function that reads the filters from the URL and returns:
//   total    how many records match
//   totals   the figures above the table, for ALL matching records
//   columns  the columns of the table: { key, label, type }
//   getRows  a function (skip, limit) that loads some rows, or all rows without a limit
// The page, the print and the CSV file all use this, so they can never differ.
import mongoose from 'mongoose';
import Cabin from '../models/Cabin.js';
import FeeDue, { PAYMENT_METHODS } from '../models/FeeDue.js';
import Notification, { NOTIFICATION_STATUSES } from '../models/Notification.js';
import Student from '../models/Student.js';
import { MONTHLY_FEES } from '../config/fees.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getDaysBetween, getMonthRange, getStudentNextDueDate } from './dateService.js';
import {
  getFeeStatus,
  getNotOverdueConditions,
  getPaidAmount,
  getStatusConditions,
  isDueSoon,
} from './feeStatus.js';
import {
  getCancelledTotal,
  getCollected,
  getCollectedBy,
  getFeeTotals,
  getOverdueSplit,
  getUnpaidTotals,
} from './figuresService.js';
import { readChoice, readMonth } from './inputHelpers.js';
import {
  CABIN_TYPES,
  findStudents,
  getFeeSearchConditions,
  getNotificationFilter,
  getStudentFilter,
  matchAll,
  STUDENT_STATUSES,
} from './listFilters.js';
import {
  CABIN_STATUSES,
  compareCabinNumbers,
  countCabins,
  getCabinOccupants,
  getCabinStatus,
} from './occupancyService.js';

const TYPE_NAMES = { AC: 'AC', NON_AC: 'Non-AC' };

// ---------- Helpers ----------

// Short ways to describe a column and a total.
// type: text, number, rupees, date, moment, mobile or status
const column = (key, label, type = 'text') => ({ key, label, type });
const rupees = (label, value) => ({ label, value, type: 'rupees' });
const number = (label, value) => ({ label, value, type: 'number' });

// getRows for a database query. A limit of 0 means "no limit" in MongoDB.
function loadRows(createQuery, formatRow) {
  return async (skip = 0, limit = 0) => {
    const records = await createQuery().skip(skip).limit(limit);
    return records.map(formatRow);
  };
}

const STUDENT_COLUMNS = [
  column('student', 'Student'),
  column('studentNumber', 'Student no.'),
];

const studentCells = (student) => ({
  studentId: student?.id ?? null, // for the link to the student page
  student: student?.name ?? 'Unknown student',
  studentNumber: student?.studentNumber ?? '',
});

// ---------- 1. Student records ----------

async function getStudentsReport(query, today) {
  const filter = await getStudentFilter(query, today);
  const [active, inactive] = await Promise.all(
    STUDENT_STATUSES.map((status) => Student.countDocuments({ $and: [filter, { status }] }))
  );

  return {
    total: active + inactive,
    totals: [
      {
        items: [
          number('Students', active + inactive),
          number('Active', active),
          number('Inactive', inactive),
        ],
      },
    ],
    columns: [
      ...STUDENT_COLUMNS,
      column('mobile', 'Mobile', 'mobile'),
      column('cabin', 'Cabin'),
      column('type', 'Type'),
      column('monthlyFee', 'Monthly fee', 'rupees'),
      column('joined', 'Joined', 'date'),
      column('nextDue', 'Next due', 'date'),
      column('status', 'Status', 'status'),
    ],
    getRows: loadRows(
      () => findStudents(filter),
      (student) => ({
        id: student.id,
        ...studentCells(student),
        mobile: student.mobileNumber,
        cabin: student.cabin?.cabinNumber ?? null,
        type: student.cabin ? TYPE_NAMES[student.cabin.type] : null,
        monthlyFee: student.cabin ? MONTHLY_FEES[student.cabin.type] : null,
        joined: student.joiningDate,
        nextDue: getStudentNextDueDate(student, today),
        status: student.status,
      })
    ),
  };
}

// ---------- 2. and 6. Payments ----------

// A cancelled payment has its amount in the "Cancelled" column.
// So adding up the "Collected" column always gives the money really collected.
const PAYMENT_COLUMNS = [
  column('paidOn', 'Paid on', 'date'),
  column('collected', 'Collected', 'rupees'),
  column('cancelled', 'Cancelled', 'rupees'),
  column('method', 'Method'),
  column('dueDate', 'For fee due', 'date'),
  column('cabin', 'Cabin'),
  column('type', 'Type'),
  column('status', 'Status', 'status'),
  column('details', 'Note'),
];

function formatPayment({ _id, payment, dueDate, cabinNumber, cabinType, student }) {
  const reason = `Cancelled on ${payment.cancelledOn?.split('-').reverse().join('/')}: ${payment.cancelReason}`;

  return {
    id: `${_id}-${payment._id}`,
    isCancelled: payment.cancelled,
    ...studentCells(student && { ...student, id: String(student._id) }),
    paidOn: payment.date,
    collected: payment.cancelled ? null : payment.amount,
    cancelled: payment.cancelled ? payment.amount : null,
    method: payment.method,
    dueDate,
    cabin: cabinNumber,
    type: TYPE_NAMES[cabinType],
    status: payment.cancelled ? 'Cancelled' : 'Received',
    details: [payment.note, payment.cancelled && reason].filter(Boolean).join('. '),
  };
}

// Payments are stored inside the fees. $unwind makes one row for each payment.
function getPaymentSteps(feeFilter, paymentFilter) {
  return [{ $match: feeFilter }, { $unwind: '$payments' }, { $match: paymentFilter }];
}

function loadPaymentRows(steps) {
  return async (skip = 0, limit = 0) => {
    const payments = await FeeDue.aggregate([
      ...steps,
      { $sort: { 'payments.date': -1, 'payments._id': -1 } }, // newest first
      { $skip: skip },
      ...(limit ? [{ $limit: limit }] : []),
      // Fill in the student
      { $lookup: { from: 'students', localField: 'student', foreignField: '_id', as: 'student' } },
      {
        $project: {
          payment: '$payments',
          student: { $first: '$student' },
          dueDate: 1,
          cabinNumber: 1,
          cabinType: 1,
        },
      },
    ]);
    return payments.map(formatPayment);
  };
}

async function countPayments(steps) {
  const [result] = await FeeDue.aggregate([...steps, { $count: 'total' }]);
  return result?.total ?? 0;
}

async function getCollectionReport(query, today) {
  const thisMonth = today.slice(0, 7);
  const month = readMonth(query.month || thisMonth, 'Month');
  // The fees of coming months are not all created yet, so "billed" would be too low
  if (month > thisMonth) throw httpError(400, 'The month cannot be in the future');
  const type = readChoice(query.type, CABIN_TYPES, 'Type');
  const method = readChoice(query.method, PAYMENT_METHODS, 'Method');

  const conditions = await getFeeSearchConditions(query.search);
  if (type) conditions.push({ cabinType: type });
  const feeFilter = matchAll(conditions);

  const { from, to } = getMonthRange(month);
  const date = { $gte: from, $lte: to };
  const steps = getPaymentSteps(
    { $and: [feeFilter, { 'payments.date': date }] },
    { 'payments.date': date, ...(method && { 'payments.method': method }) }
  );

  const options = { from, to, feeFilter, method };
  const [total, collected, cancelled, byMethod, byType, billed] = await Promise.all([
    countPayments(steps),
    getCollected(options),
    getCancelledTotal(options),
    getCollectedBy('method', options),
    getCollectedBy('type', options),
    getFeeTotals({ $and: [feeFilter, { dueDate: date }] }),
  ]);

  return {
    total,
    totals: [
      {
        title: 'Collected (by payment date)',
        items: [
          rupees('Total collected', collected),
          rupees('Cancelled, not counted', cancelled),
        ],
      },
      {
        title: 'Collected by payment method',
        items: PAYMENT_METHODS.map((name) => rupees(name, byMethod[name] ?? 0)),
      },
      {
        title: 'Collected by cabin type',
        items: CABIN_TYPES.map((name) => rupees(TYPE_NAMES[name], byType[name] ?? 0)),
      },
      {
        // A fee has no payment method, so this total ignores the method filter
        title: method ? 'Billed (by fee due date, all payment methods)' : 'Billed (by fee due date)',
        items: [
          rupees('Fees due in this month', billed.amount),
          rupees('Of these, paid until today', billed.paid),
          rupees('Of these, still unpaid', billed.remaining),
        ],
      },
    ],
    columns: [PAYMENT_COLUMNS[0], ...STUDENT_COLUMNS, ...PAYMENT_COLUMNS.slice(1)],
    getRows: loadPaymentRows(steps),
  };
}

async function getPaymentsReport(query, today) {
  if (!mongoose.isObjectIdOrHexString(query.studentId)) throw httpError(400, 'Choose a student');
  const student = await Student.findById(query.studentId);
  if (!student) throw httpError(404, 'Student not found');

  const ofStudent = { student: student._id };
  const steps = getPaymentSteps(ofStudent, {});
  const allDates = { from: '2000-01-01', to: '2100-12-31', feeFilter: ofStudent };

  const [total, collected, cancelled, unpaid] = await Promise.all([
    countPayments(steps),
    getCollected(allDates),
    getCancelledTotal(allDates),
    getUnpaidTotals(ofStudent, today),
  ]);

  return {
    subtitle: `${student.name} (${student.studentNumber}), ${student.status}`,
    total,
    totals: [
      {
        items: [
          rupees('Total collected', collected),
          rupees('Cancelled, not counted', cancelled),
          rupees('Overdue now', unpaid.totalOverdue),
          rupees('Not overdue yet', unpaid.totalPending),
        ],
      },
    ],
    columns: PAYMENT_COLUMNS,
    getRows: loadPaymentRows(steps),
  };
}

// ---------- 3. and 4. Unpaid fees ----------

export function formatFeeRow(fee, today) {
  const paid = getPaidAmount(fee);

  return {
    id: fee.id,
    ...studentCells(fee.student),
    mobile: fee.student?.mobileNumber ?? null,
    studentStatus: fee.student?.status ?? null,
    cabin: fee.cabinNumber,
    type: TYPE_NAMES[fee.cabinType],
    dueDate: fee.dueDate,
    daysOverdue: Math.max(0, getDaysBetween(fee.dueDate, today)),
    amount: fee.amount,
    paid,
    remaining: fee.amount - paid,
    status: getFeeStatus(fee, today),
  };
}

// Fees with their student, the oldest due date first
export function findFees(conditions) {
  return FeeDue.find(matchAll(conditions)).sort({ dueDate: 1, _id: 1 }).populate('student');
}

// The conditions for the filters that both reports have
async function getUnpaidFeeFilters(query) {
  const type = readChoice(query.type, CABIN_TYPES, 'Type');
  const studentStatus = readChoice(query.studentStatus, STUDENT_STATUSES, 'Student status');

  const conditions = await getFeeSearchConditions(query.search);
  if (type) conditions.push({ cabinType: type });
  if (studentStatus) {
    const ids = await Student.find({ status: studentStatus }).distinct('_id');
    conditions.push({ student: { $in: ids } });
  }
  return conditions;
}

const FEE_COLUMNS = [
  ...STUDENT_COLUMNS,
  column('mobile', 'Mobile', 'mobile'),
  column('studentStatus', 'Student is', 'status'),
  column('cabin', 'Cabin'),
  column('type', 'Type'),
  column('dueDate', 'Due date', 'date'),
];
const AMOUNT_COLUMNS = [
  column('amount', 'Fee', 'rupees'),
  column('paid', 'Paid', 'rupees'),
  column('remaining', 'Remaining', 'rupees'),
];

async function getPendingReport(query, today) {
  const due = readChoice(query.due, ['soon', 'all'], 'Due') || 'soon';
  const conditions = [...(await getUnpaidFeeFilters(query)), ...getNotOverdueConditions(today)];
  if (due === 'soon') conditions.push(isDueSoon(today));

  const totals = await getFeeTotals(matchAll(conditions));

  return {
    total: totals.count,
    totals: [
      {
        items: [
          number('Fees', totals.count),
          number('Students', totals.students),
          rupees('Already paid in part', totals.paid),
          rupees('Remaining to pay', totals.remaining),
        ],
      },
    ],
    columns: [...FEE_COLUMNS, ...AMOUNT_COLUMNS, column('status', 'Status', 'status')],
    getRows: loadRows(
      () => findFees(conditions),
      (fee) => formatFeeRow(fee, today)
    ),
  };
}

async function getOverdueReport(query, today) {
  const conditions = [
    ...(await getUnpaidFeeFilters(query)),
    ...getStatusConditions('Overdue', today),
  ];
  const totals = await getOverdueSplit(conditions);

  return {
    total: totals.count,
    totals: [
      {
        items: [
          number('Overdue fees', totals.count),
          number('Students', totals.students),
          rupees('Total overdue', totals.remaining),
          rupees('From Active students', totals.remainingActive),
          rupees('From Inactive students', totals.remainingInactive),
        ],
      },
    ],
    columns: [...FEE_COLUMNS, column('daysOverdue', 'Days overdue', 'number'), ...AMOUNT_COLUMNS],
    getRows: loadRows(
      () => findFees(conditions),
      (fee) => formatFeeRow(fee, today)
    ),
  };
}

// ---------- 5. Cabins ----------

async function getCabinsReport(query) {
  const type = readChoice(query.type, CABIN_TYPES, 'Type');
  const status = readChoice(query.status, CABIN_STATUSES, 'Status');

  // As on the Cabins page: few cabins, and their status is not in the database
  const [cabins, occupants] = await Promise.all([Cabin.find(), getCabinOccupants()]);
  const matching = cabins
    .filter((cabin) => type === '' || cabin.type === type)
    .filter((cabin) => status === '' || getCabinStatus(cabin, occupants) === status)
    .sort(compareCabinNumbers);

  const rows = matching.map((cabin) => ({
    id: cabin.id,
    cabin: cabin.cabinNumber,
    type: TYPE_NAMES[cabin.type],
    floor: cabin.floor,
    status: getCabinStatus(cabin, occupants),
    studentId: occupants.get(cabin.id)?.id ?? null,
    student: occupants.get(cabin.id)?.name ?? null,
    monthlyFee: MONTHLY_FEES[cabin.type],
  }));

  const countGroup = (title, group) => {
    const counts = countCabins(group, occupants);
    return {
      title,
      items: [
        number('Cabins', counts.total),
        number('Occupied', counts.occupied),
        number('Available', counts.available),
        number('Inactive', counts.inactive),
      ],
    };
  };

  return {
    total: rows.length,
    totals: [
      countGroup('All cabins', matching),
      ...CABIN_TYPES.map((name) =>
        countGroup(
          TYPE_NAMES[name],
          matching.filter((cabin) => cabin.type === name)
        )
      ),
    ],
    columns: [
      column('cabin', 'Cabin'),
      column('type', 'Type'),
      column('floor', 'Floor'),
      column('status', 'Status', 'status'),
      column('student', 'Student'),
      column('monthlyFee', 'Monthly fee', 'rupees'),
    ],
    getRows: async (skip = 0, limit = rows.length) => rows.slice(skip, skip + limit),
  };
}

// ---------- 7. WhatsApp notifications ----------

const KIND_NAMES = { live: 'Real', test: 'Simulated' };

async function getNotificationsReport(query) {
  const kind = readChoice(query.kind, Object.keys(KIND_NAMES), 'Kind');
  const filter = await getNotificationFilter(query);
  if (query.from && query.to && query.from > query.to) {
    throw httpError(400, 'The From date cannot be after the To date');
  }
  if (kind) filter.mode = kind;

  const groups = await Notification.aggregate([
    { $match: filter },
    { $group: { _id: { mode: '$mode', status: '$status' }, count: { $sum: 1 } } },
  ]);
  const count = (mode, status) =>
    groups.find(({ _id }) => _id.mode === mode && _id.status === status)?.count ?? 0;
  const countAll = (mode) =>
    groups.filter(({ _id }) => _id.mode === mode).reduce((sum, group) => sum + group.count, 0);

  // Real and simulated messages are never added together
  const realTotals = {
    title: 'Real WhatsApp messages',
    items: [
      number('All real messages', countAll('live')),
      ...NOTIFICATION_STATUSES.filter((status) => status !== 'Simulated').map((status) =>
        number(status, count('live', status))
      ),
    ],
  };
  const simulatedTotals = {
    title: 'Simulated messages (test mode, nothing was sent)',
    items: [number('Simulated', countAll('test'))],
  };

  return {
    total: countAll('live') + countAll('test'),
    totals: [
      ...(kind === 'test' ? [] : [realTotals]),
      ...(kind === 'live' ? [] : [simulatedTotals]),
    ],
    columns: [
      column('createdAt', 'Created', 'moment'),
      column('kind', 'Kind'),
      column('status', 'Status', 'status'),
      column('student', 'Student'),
      column('mobile', 'Mobile', 'mobile'),
      column('cabin', 'Cabin'),
      column('dueDate', 'Fee due', 'date'),
      column('remaining', 'Remaining then', 'rupees'),
      column('reminder', 'Reminder'),
      column('details', 'Problem'),
    ],
    getRows: loadRows(
      () => Notification.find(filter).sort({ createdAt: -1, _id: -1 }),
      formatNotificationRow
    ),
  };
}

export function formatNotificationRow(item) {
  return {
    id: item.id,
    createdAt: item.createdAt,
    kind: KIND_NAMES[item.mode],
    status: item.status,
    studentId: String(item.student),
    student: item.studentName,
    mobile: item.mobileNumber,
    cabin: item.cabinNumber,
    dueDate: item.dueDate,
    remaining: item.remainingAmount,
    reminder: item.type === 'Manual' ? 'Manual' : `Automatic, day ${item.reminderDay}`,
    details: item.error,
  };
}

// ---------- All reports by the name in the URL ----------

const REPORTS = {
  students: getStudentsReport,
  collection: getCollectionReport,
  pending: getPendingReport,
  overdue: getOverdueReport,
  cabins: getCabinsReport,
  payments: getPaymentsReport,
  notifications: getNotificationsReport,
};

export async function getReport(name, query, today) {
  // Object.hasOwn ignores built-in names such as "constructor"
  if (!Object.hasOwn(REPORTS, name)) throw httpError(404, 'Report not found');
  return REPORTS[name](query, today);
}
