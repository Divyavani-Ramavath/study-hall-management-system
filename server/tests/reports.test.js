// Automated tests for the dashboard and the reports. Run them with: npm test
// Every total below was worked out by hand from the made-up students in addTestData().
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { options, TEST_DATABASE, uri } from './testDatabase.js';

process.env.JWT_SECRET ??= 'only-for-the-tests-only-for-the-tests';
const { default: app } = await import('../app.js');
const { default: Cabin } = await import('../models/Cabin.js');
const { default: FeeDue } = await import('../models/FeeDue.js');
const { default: Notification } = await import('../models/Notification.js');
const { default: Student } = await import('../models/Student.js');
const { toCsv } = await import('../services/csvService.js');
const { getDashboard } = await import('../services/dashboardService.js');
const { getLastMonths } = await import('../services/dateService.js');
const { getStudentGroups } = await import('../services/figuresService.js');
const { getReport } = await import('../services/reportService.js');

const TODAY = '2026-03-15';
const models = [Cabin, Student, FeeDue, Notification];
const ids = {}; // student name -> id

async function clearTestData() {
  // Extra safety: never delete anything outside the test database
  assert.equal(mongoose.connection.name, TEST_DATABASE);
  await Promise.all(models.map((model) => model.deleteMany()));
}

// ---------- The made-up study hall ----------

let requestNumber = 0;
function paid(amount, date, method = 'Cash', extra = {}) {
  requestNumber += 1;
  return { amount, date, method, requestId: `report-${requestNumber}`, ...extra };
}
const CANCELLED = { cancelled: true, cancelReason: 'Wrong student', cancelledOn: '2026-03-06' };

async function addStudent(name, number, cabin, status = 'Active', extra = {}) {
  const student = await Student.create({
    name,
    studentNumber: number,
    mobileNumber: '+919876543210',
    cabin: status === 'Active' ? cabin._id : null,
    joiningDate: '2026-01-01',
    feesTrackedFrom: '2026-01-01',
    status,
    ...extra,
  });
  ids[name] = student.id;
  return (dueDate, payments = []) =>
    FeeDue.create({
      student: student._id,
      dueDate,
      amount: cabin.type === 'AC' ? 1500 : 1000,
      cabinNumber: cabin.cabinNumber,
      cabinType: cabin.type,
      payments,
    });
}

/*
  Today is 15 March 2026. AC costs 1500, Non-AC costs 1000.

  Student       Cabin  Fee due  Payments                                Left   Group
  Late Lata     AC     10 Jan   1000 on 31 Jan UPI + 500 on 1 Feb Cash     0
                       10 Feb   1500 on 2 Mar UPI                          0
                       10 Mar   500 on 12 Mar Cash                      1000   Overdue
  Cancel Chand  Non-AC  5 Mar   1000 on 5 Mar Cash, CANCELLED           1000   Overdue
  Today Tara    AC     15 Mar   -                                       1500   Pending (due today)
  Part Pari     Non-AC 22 Mar   400 on 14 Mar Bank Transfer              600   Pending (7 days away)
  Far Farid     AC     23 Mar   -                                       1500   Paid (8 days away)
  Paid Priya    Non-AC 15 Mar   1000 on 15 Mar UPI                         0   Paid
  New Neel      Non-AC -        no fees yet                                    Paid
  Gone Gita     Non-AC  1 Feb   300 on 28 Feb Cash                       700   (Inactive)
*/
async function addTestData() {
  const [a1, a2, a3, a4, n1, n2, n3, n4] = await Cabin.create(
    ['AC', 'AC', 'AC', 'AC', 'NON_AC', 'NON_AC', 'NON_AC', 'NON_AC'].map((type, i) => ({
      cabinNumber: `T-${i + 1}`,
      type,
    }))
  );
  await Cabin.create({ cabinNumber: 'T-9', type: 'NON_AC', isActive: false });

  const lata = await addStudent('Late Lata', 'T-1', a1);
  const lataJanuary = await lata('2026-01-10', [
    paid(1000, '2026-01-31', 'UPI'),
    paid(500, '2026-02-01'),
  ]);
  await lata('2026-02-10', [paid(1500, '2026-03-02', 'UPI')]);
  await lata('2026-03-10', [paid(500, '2026-03-12')]);

  const chand = await addStudent('Cancel Chand', 'T-2', n1);
  await chand('2026-03-05', [paid(1000, '2026-03-05', 'Cash', CANCELLED)]);
  const tara = await addStudent('Today Tara', 'T-3', a2);
  await tara('2026-03-15');
  const pari = await addStudent('Part Pari', 'T-4', n2);
  await pari('2026-03-22', [paid(400, '2026-03-14', 'Bank Transfer')]);
  const farid = await addStudent('Far Farid', 'T-5', a3);
  await farid('2026-03-23');
  const priya = await addStudent('Paid Priya', 'T-6', n3);
  await priya('2026-03-15', [paid(1000, '2026-03-15', 'UPI')]);
  await addStudent('New Neel', 'T-7', n4, 'Active', { feesTrackedFrom: null });
  const gita = await addStudent('Gone Gita', 'T-8', n1, 'Inactive');
  await gita('2026-02-01', [paid(300, '2026-02-28')]);

  // a4 stays empty: 1 available cabin
  assert.equal(a4.type, 'AC');

  // Reminders. In India, 28 February 18:30 UTC is already 1 March 00:00.
  const reminders = [
    ['live', 'Delivered', '2026-02-28T18:30:00Z'],
    ['live', 'Failed', '2026-02-28T18:29:59Z'],
    ['live', 'Unknown', '2026-03-10T05:00:00Z'],
    ['test', 'Simulated', '2026-03-11T05:00:00Z'],
    ['test', 'Simulated', '2026-03-12T05:00:00Z'],
  ];
  await Notification.create(
    reminders.map(([mode, status, createdAt], i) => ({
      student: lataJanuary.student,
      feeDue: lataJanuary._id,
      mobileNumber: '+919876543210',
      studentName: 'Late Lata',
      cabinNumber: 'T-1',
      remainingAmount: 1000,
      dueDate: '2026-01-10',
      text: 'Test',
      type: 'Manual',
      scheduledDate: `2026-03-0${i + 1}`,
      mode,
      status,
      createdAt,
    }))
  );
}

let server;
let baseUrl;

before(async () => {
  if (!uri) return;
  await mongoose.connect(uri, { dbName: TEST_DATABASE, serverSelectionTimeoutMS: 10000 });
  await Promise.all(models.map((model) => model.init()));
  await clearTestData();
  await addTestData(); // the tests only read, so adding it once is enough
  await new Promise((resolve) => {
    server = app.listen(0, resolve); // 0 = any free port
  });
  baseUrl = `http://localhost:${server.address().port}/api`;
});

after(async () => {
  if (!uri) return;
  await new Promise((resolve) => server.close(resolve));
  await clearTestData();
  await mongoose.disconnect();
});

// ---------- Helpers ----------

// Loads a report and puts its totals in one simple object: { "Total collected": 3400, ... }
async function load(name, query = {}) {
  const report = await getReport(name, query, TODAY);
  const values = {};
  for (const { title, items } of report.totals) {
    for (const { label, value } of items) {
      values[label] = value;
      if (title) values[`${title}: ${label}`] = value;
    }
  }
  return { ...report, values, rows: await report.getRows() };
}

const names = (rows) => rows.map((row) => row.student);
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0);

// ---------- Dashboard ----------

test('the last months, also across New Year', () => {
  assert.deepEqual(getLastMonths('2026-02-28', 3), ['2025-12', '2026-01', '2026-02']);
  assert.deepEqual(getLastMonths('2026-12-31', 2), ['2026-11', '2026-12']);
});

test('every Active student is in exactly one group', options, async () => {
  const groups = await getStudentGroups(TODAY);
  const expected = {
    Overdue: ['Late Lata', 'Cancel Chand'],
    Pending: ['Today Tara', 'Part Pari'],
    Paid: ['Far Farid', 'Paid Priya', 'New Neel'],
  };
  for (const [group, students] of Object.entries(expected)) {
    assert.deepEqual(groups[group].map(String).sort(), students.map((name) => ids[name]).sort());
  }

  const { students } = await getDashboard(TODAY);
  assert.deepEqual(students, { total: 7, paid: 3, pending: 2, overdue: 2, withoutFees: 1 });
  assert.equal(students.paid + students.pending + students.overdue, students.total);
});

test('dashboard money, cabins and short lists', options, async () => {
  const dashboard = await getDashboard(TODAY);

  // March: 1500 + 500 + 400 + 1000. The cancelled 1000 is not counted.
  assert.equal(dashboard.collectedThisMonth, 3400);
  assert.deepEqual(dashboard.collectedByMonth, [
    { month: '2025-10', amount: 0 },
    { month: '2025-11', amount: 0 },
    { month: '2025-12', amount: 0 },
    { month: '2026-01', amount: 1000 },
    { month: '2026-02', amount: 800 }, // 500 + 300
    { month: '2026-03', amount: 3400 },
  ]);

  // Lata 1000 + Chand 1000, and Gita (Inactive) 700
  assert.deepEqual(dashboard.overdue, { total: 2700, active: 2000, inactive: 700 });
  assert.equal(dashboard.dueSoon, 2100); // Tara 1500 + Pari 600
  assert.deepEqual(dashboard.cabins, { total: 9, available: 1, occupied: 7, inactive: 1 });

  assert.deepEqual(names(dashboard.dueToday.rows), ['Today Tara']);
  assert.deepEqual(names(dashboard.longestOverdue.rows), ['Gone Gita', 'Cancel Chand', 'Late Lata']);
  assert.deepEqual(dashboard.longestOverdue.rows.map((row) => row.daysOverdue), [42, 10, 5]);
  assert.equal(dashboard.reminderProblems.total, 2);
  assert.deepEqual(dashboard.reminderProblems.rows.map((row) => row.status), ['Unknown', 'Failed']);
});

// ---------- Reports ----------

test('collection: a late payment counts in the month it was paid', options, async () => {
  const january = await load('collection', { month: '2026-01' });
  assert.equal(january.values['Total collected'], 1000); // only the first part
  assert.equal(january.values['Fees due in this month'], 1500);
  assert.equal(january.values['Of these, paid until today'], 1500);

  const february = await load('collection', { month: '2026-02' });
  assert.equal(february.values['Total collected'], 800); // Lata 500 + Gita 300
  assert.equal(february.values['Fees due in this month'], 2500); // Lata 1500 + Gita 1000
  assert.equal(february.values['Of these, still unpaid'], 700); // Gita
});

test('collection: totals by method and type, cancelled payments separate', options, async () => {
  const { values, rows, total } = await load('collection'); // no month = this month

  assert.equal(total, 5); // four received and one cancelled
  assert.equal(values['Total collected'], 3400);
  assert.equal(values['Cancelled, not counted'], 1000);
  assert.deepEqual(
    [values.Cash, values.UPI, values['Bank Transfer'], values.Other],
    [500, 2500, 400, 0]
  );
  assert.deepEqual([values.AC, values['Non-AC']], [2000, 1400]);
  // Lata 1500, Chand 1000, Tara 1500, Pari 1000, Farid 1500, Priya 1000
  assert.equal(values['Fees due in this month'], 7500);
  assert.equal(sum(rows, 'collected'), 3400);
  assert.equal(sum(rows, 'cancelled'), 1000);

  const cash = await load('collection', { method: 'Cash', type: 'AC' });
  assert.equal(cash.values['Total collected'], 500);
  assert.equal(cash.total, 1);
});

test('pending: next 7 days, or all', options, async () => {
  const soon = await load('pending');
  assert.deepEqual(names(soon.rows), ['Today Tara', 'Part Pari']);
  assert.equal(soon.values['Remaining to pay'], 2100);
  assert.equal(soon.values['Already paid in part'], 400);

  const all = await load('pending', { due: 'all' });
  assert.deepEqual(names(all.rows), ['Today Tara', 'Part Pari', 'Far Farid']);
  assert.equal(all.values['Remaining to pay'], 3600);
});

test('overdue: days, mobile number, and Inactive students separate', options, async () => {
  const { rows, values } = await load('overdue');
  assert.deepEqual(names(rows), ['Gone Gita', 'Cancel Chand', 'Late Lata']);
  assert.deepEqual(rows.map((row) => row.remaining), [700, 1000, 1000]);
  assert.equal(rows[0].mobile, '+919876543210');
  assert.equal(values['Total overdue'], 2700);
  assert.equal(values['From Active students'], 2000);
  assert.equal(values['From Inactive students'], 700);

  const inactive = await load('overdue', { studentStatus: 'Inactive' });
  assert.deepEqual(names(inactive.rows), ['Gone Gita']);
  const ac = await load('overdue', { type: 'AC' });
  assert.equal(ac.values['Total overdue'], 1000);
});

test('students and cabins', options, async () => {
  const students = await load('students');
  assert.deepEqual([students.values.Active, students.values.Inactive], [7, 1]);
  assert.equal((await load('students', { type: 'AC' })).total, 3);

  const { values } = await load('cabins');
  assert.equal(values['AC: Occupied'], 3);
  assert.equal(values['AC: Available'], 1);
  assert.equal(values['Non-AC: Occupied'], 4);
  assert.equal(values['Non-AC: Inactive'], 1);
});

test('payment history of one student keeps cancelled payments, marked', options, async () => {
  const lata = await load('payments', { studentId: ids['Late Lata'] });
  assert.equal(lata.total, 4);
  assert.equal(lata.values['Total collected'], 3500); // 1000 + 500 + 1500 + 500
  assert.equal(lata.values['Overdue now'], 1000);

  const chand = await load('payments', { studentId: ids['Cancel Chand'] });
  assert.equal(chand.rows[0].status, 'Cancelled');
  assert.equal(chand.rows[0].details, 'Cancelled on 06/03/2026: Wrong student');
  assert.equal(chand.values['Total collected'], 0);
  assert.equal(chand.values['Cancelled, not counted'], 1000);
});

test('notifications: real and simulated separate, days follow India time', options, async () => {
  const all = await load('notifications');
  assert.equal(all.values['All real messages'], 3);
  assert.equal(all.values['Simulated'], 2);

  const march = await load('notifications', { from: '2026-03-01', to: '2026-03-31', kind: 'live' });
  assert.equal(march.total, 2);
  assert.equal(march.values.Delivered, 1);
  assert.equal(march.values.Failed, 0); // one second before March in India
});

// ---------- CSV ----------

test('CSV: the columns and totals match the page', options, async () => {
  for (const [name, column, label] of [
    ['collection', 'collected', 'Total collected'],
    ['overdue', 'remaining', 'Total overdue'],
    ['pending', 'remaining', 'Remaining to pay'],
  ]) {
    const report = await load(name);
    const lines = toCsv(report, report.rows).slice(1).split('\r\n'); // without the UTF-8 mark
    const index = report.columns.findIndex(({ key }) => key === column);

    // No cell in this test data has a comma, so split(',') is enough here
    const rows = lines.slice(1, lines.indexOf(''));
    const total = rows.reduce((amount, line) => amount + Number(line.split(',')[index]), 0);

    assert.equal(rows.length, report.total);
    assert.equal(total, report.values[label]);
    assert.ok(lines.includes(`${label} (₹),${report.values[label]}`));
  }
});

test('CSV: safe text, mobile numbers, dates and Indian languages', () => {
  const columns = [
    { key: 'text', label: 'Name', type: 'text' },
    { key: 'mobile', label: 'Mobile', type: 'mobile' },
    { key: 'date', label: 'Date', type: 'date' },
    { key: 'moment', label: 'Created', type: 'moment' },
    { key: 'amount', label: 'Amount', type: 'rupees' },
  ];
  const toCell = (text) => toCsv({ columns, totals: [] }, [{ text }]).split('\r\n')[1].split(',')[0];

  for (const text of ['=1+1', '+91', '-5', '@SUM(A1)', ' =1+1', '\t=1+1', '007', '1-2', 'MAR-1']) {
    assert.equal(toCell(text), `'${text}`);
  }
  for (const text of ['Asha Rao', 'S-1', 'C-12', '12', 'Mary 2', 'A=B', 'లక్ష్మి', 'राहुल']) {
    assert.equal(toCell(text), text);
  }

  const row = {
    text: '=HYPERLINK("http://bad","x")',
    mobile: '+919876543210',
    date: '2026-01-31',
    moment: new Date('2026-01-31T18:30:00Z'), // already 1 February in India
    amount: 1500,
  };
  assert.equal(
    toCsv({ columns, totals: [] }, [row]),
    '\uFEFFName,Mobile (+91),Date,Created,Amount (₹)\r\n' +
      `"'=HYPERLINK(""http://bad"",""x"")",98765 43210,2026-01-31,2026-02-01 00:00,1500\r\n\r\n`
  );
});

// ---------- Protection ----------

test('dashboard and reports need a login', options, async () => {
  for (const path of ['/dashboard', '/reports/overdue', '/reports/overdue/csv']) {
    assert.equal((await fetch(baseUrl + path)).status, 401);
  }
});

test('wrong filters are refused', options, async () => {
  const wrong = [
    ['collection', { month: '2026-13' }],
    ['collection', { month: '2026-04' }], // in the future
    ['collection', { method: 'Gold' }],
    ['pending', { due: 'never' }],
    ['overdue', { type: 'XL' }],
    ['cabins', { status: 'Broken' }],
    ['payments', {}],
    ['notifications', { from: '2026-02-30' }],
    ['notifications', { from: '2026-03-02', to: '2026-03-01' }],
  ];
  for (const [name, query] of wrong) {
    await assert.rejects(getReport(name, query, TODAY), { status: 400 });
  }
  await assert.rejects(getReport('constructor', {}, TODAY), { status: 404 });
});
