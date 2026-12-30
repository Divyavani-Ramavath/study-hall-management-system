// Automated tests for the fee rules. Run them with: npm test
// They need MongoDB, so they use MONGODB_URI from server/.env, but in a separate
// database called "study_hall_test". Your real data is never touched.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Cabin from '../models/Cabin.js';
import FeeDue from '../models/FeeDue.js';
import Student from '../models/Student.js';
import { FEE_STATUSES, getFeeStatus, getStatusConditions } from '../services/feeStatus.js';
import {
  cancelPayment,
  chooseFeesTrackedFrom,
  deleteStudentAndFees,
  getUnpaidFeesDueBy,
  recordPayment,
  syncStudentFees,
  updateFeesAfterEdit,
} from '../services/feeService.js';

const TEST_DATABASE = 'study_hall_test';
dotenv.config({ quiet: true });
const uri = process.env.MONGODB_URI;
// Without a database, these tests are skipped instead of failing
const options = { skip: uri ? false : 'MONGODB_URI is missing in server/.env' };

async function clearTestData() {
  // Extra safety: never delete anything outside the test database
  assert.equal(mongoose.connection.name, TEST_DATABASE);
  await Promise.all([Cabin.deleteMany(), Student.deleteMany(), FeeDue.deleteMany()]);
}

let acCabin;
let nonAcCabin;

before(async () => {
  if (!uri) return;
  await mongoose.connect(uri, { dbName: TEST_DATABASE, serverSelectionTimeoutMS: 10000 });
  await Promise.all([Cabin.init(), Student.init(), FeeDue.init()]); // create the unique indexes
});

beforeEach(async () => {
  if (!uri) return;
  await clearTestData();
  acCabin = await Cabin.create({ cabinNumber: 'T-1', type: 'AC' });
  nonAcCabin = await Cabin.create({ cabinNumber: 'T-2', type: 'NON_AC' });
});

after(async () => {
  if (!uri) return;
  await clearTestData();
  await mongoose.disconnect();
});

// ---------- Helpers ----------

async function addStudent(joiningDate, today, feesTrackedFrom = joiningDate) {
  const student = await Student.create({
    name: 'Test Student',
    studentNumber: 'T-1',
    mobileNumber: '+919876543210',
    cabin: acCabin.id,
    joiningDate,
    feesTrackedFrom,
  });
  await syncStudentFees(student, today);
  return student;
}

// Changes a student the same way as the student controller does
async function editStudent(student, changes, today) {
  const old = {
    status: student.status,
    joiningDate: student.joiningDate,
    feesTrackedFrom: student.feesTrackedFrom,
  };
  student.set(changes);
  chooseFeesTrackedFrom(student, changes.feesTrackedFrom, old, today);
  await student.save();
  await updateFeesAfterEdit(student, old, today);
}

let requestNumber = 0;
function payment(amount, extra = {}) {
  requestNumber += 1;
  return {
    amount,
    date: '2026-01-31',
    method: 'Cash',
    note: '',
    requestId: `test-${requestNumber}`,
    ...extra,
  };
}

const getFee = (dueDate) => FeeDue.findOne({ dueDate });
const getDates = async () => (await FeeDue.find().sort({ dueDate: 1 })).map((fee) => fee.dueDate);

// ---------- Tests ----------

test('creating fees twice, or at the same moment, makes no duplicates', options, async () => {
  const student = await addStudent('2026-01-15', '2026-03-20');
  const expected = ['2026-01-15', '2026-02-15', '2026-03-15', '2026-04-15'];
  assert.deepEqual(await getDates(), expected);

  await syncStudentFees(student, '2026-03-20');
  assert.deepEqual(await getDates(), expected);

  await FeeDue.deleteMany();
  await Promise.all([1, 2, 3, 4].map(() => syncStudentFees(student, '2026-03-20')));
  assert.deepEqual(await getDates(), expected);
});

test('month-end dates: 31, 28, 31, 30', options, async () => {
  await addStudent('2026-01-31', '2026-03-31');
  assert.deepEqual(await getDates(), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
});

test('no fees before "track fees from", and none at all without that date', options, async () => {
  const student = await addStudent('2020-01-31', '2026-03-10', '2026-02-01');
  assert.deepEqual(await getDates(), ['2026-02-28', '2026-03-31']);

  await FeeDue.deleteMany();
  student.feesTrackedFrom = null;
  await syncStudentFees(student, '2026-03-10');
  assert.deepEqual(await getDates(), []);
});

test('all four statuses', () => {
  const fee = (paid, extra = {}) => ({
    amount: 1500,
    dueDate: '2026-02-15',
    payments: paid ? [{ amount: paid, cancelled: false, ...extra }] : [],
  });

  assert.equal(getFeeStatus(fee(0), '2026-02-14'), 'Pending');
  assert.equal(getFeeStatus(fee(0), '2026-02-15'), 'Pending'); // the due date itself
  assert.equal(getFeeStatus(fee(0), '2026-02-16'), 'Overdue');
  assert.equal(getFeeStatus(fee(500), '2026-02-15'), 'Partially Paid');
  assert.equal(getFeeStatus(fee(500), '2026-02-16'), 'Overdue');
  assert.equal(getFeeStatus(fee(1500), '2026-02-16'), 'Paid');
  assert.equal(getFeeStatus(fee(1500, { cancelled: true }), '2026-02-15'), 'Pending');
});

test('searching by status finds the same fees as the status function', options, async () => {
  const today = '2026-04-15';
  await addStudent('2026-01-15', today);
  await recordPayment((await getFee('2026-01-15')).id, payment(1500));
  await recordPayment((await getFee('2026-02-15')).id, payment(500));
  await recordPayment((await getFee('2026-04-15')).id, payment(500));
  // January Paid, February and March Overdue, April Partially Paid, May Pending
  const fees = await FeeDue.find();

  for (const status of FEE_STATUSES) {
    const found = await FeeDue.find({ $and: getStatusConditions(status, today) });
    const expected = fees.filter((fee) => getFeeStatus(fee, today) === status);
    assert.ok(expected.length > 0, status);
    assert.deepEqual(found.map((fee) => fee.id).sort(), expected.map((fee) => fee.id).sort());
  }
});

test('part payments add up, and overpayment is refused', options, async () => {
  await addStudent('2026-01-31', '2026-01-31');
  const { id } = await getFee('2026-01-31');

  await recordPayment(id, payment(500));
  await assert.rejects(recordPayment(id, payment(1001)), /Only ₹1,000 is left to pay/);
  const fee = await recordPayment(id, payment(1000));
  assert.equal(getFeeStatus(fee, '2026-01-31'), 'Paid');
  await assert.rejects(recordPayment(id, payment(1)), /already fully paid/);
});

test('payments at the same moment cannot overpay a fee', options, async () => {
  await addStudent('2026-01-31', '2026-01-31');
  const { id } = await getFee('2026-01-31');

  const results = await Promise.allSettled([1, 2, 3, 4, 5].map(() => recordPayment(id, payment(1000))));
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal((await getFee('2026-01-31')).payments.length, 1);
});

test('a double click records the payment only once', options, async () => {
  await addStudent('2026-01-31', '2026-01-31');
  const { id } = await getFee('2026-01-31');
  const samePayment = payment(500);

  await Promise.all([recordPayment(id, samePayment), recordPayment(id, samePayment)]);
  assert.equal((await getFee('2026-01-31')).payments.length, 1);
  // Same form, but another amount: tell the admin instead of ignoring it
  await assert.rejects(recordPayment(id, { ...samePayment, amount: 600 }), /already recorded/);
});

test('a cancelled payment stays in the history but does not count', options, async () => {
  await addStudent('2026-01-31', '2026-01-31');
  const { id } = await getFee('2026-01-31');
  const paid = await recordPayment(id, payment(1500));
  const paymentId = paid.payments[0].id;

  const fee = await cancelPayment(id, paymentId, 'Wrong student', '2026-01-31');
  assert.equal(getFeeStatus(fee, '2026-01-31'), 'Pending');
  assert.equal(fee.payments.length, 1);
  assert.equal(fee.payments[0].cancelReason, 'Wrong student');

  await assert.rejects(cancelPayment(id, paymentId, 'Again', '2026-01-31'), /already cancelled/);
  await recordPayment(id, payment(1500)); // the fee can be paid again
});

test('paying late does not change the next due date', options, async () => {
  const student = await addStudent('2026-01-31', '2026-02-20');
  await recordPayment((await getFee('2026-01-31')).id, payment(1500, { date: '2026-02-20' }));

  await syncStudentFees(student, '2026-03-01');
  assert.deepEqual(await getDates(), ['2026-01-31', '2026-02-28', '2026-03-31']);
});

test('changing cabin type changes only future fees without payments', options, async () => {
  const student = await addStudent('2026-01-15', '2026-02-20'); // January, February, 15 March
  await editStudent(student, { cabin: nonAcCabin.id }, '2026-02-20');

  assert.equal((await getFee('2026-02-15')).amount, 1500); // past: not changed
  assert.equal((await getFee('2026-03-15')).amount, 1000);
  assert.equal((await getFee('2026-03-15')).cabinNumber, 'T-2');

  // An early payment protects the future fee from changes
  await recordPayment((await getFee('2026-03-15')).id, payment(200));
  await editStudent(student, { cabin: acCabin.id }, '2026-02-20');
  assert.equal((await getFee('2026-03-15')).amount, 1000);
});

test('deactivating, then reactivating a student', options, async () => {
  const student = await addStudent('2026-01-31', '2026-02-28'); // January, February, March
  await editStudent(student, { status: 'Inactive', cabin: null }, '2026-02-28');
  // Unpaid fees that are already due stay (also the one due today). March is removed.
  assert.deepEqual(await getDates(), ['2026-01-31', '2026-02-28']);

  await syncStudentFees(student, '2026-05-10'); // nothing new while inactive
  assert.deepEqual(await getDates(), ['2026-01-31', '2026-02-28']);

  await editStudent(student, { status: 'Active', cabin: acCabin.id }, '2026-06-10');
  assert.equal(student.feesTrackedFrom, '2026-06-10');
  // March, April and May are not charged
  assert.deepEqual(await getDates(), ['2026-01-31', '2026-02-28', '2026-06-30']);
});

test('changing "track fees from" adds or removes unpaid fees', options, async () => {
  const student = await addStudent('2026-01-15', '2026-03-20');
  await recordPayment((await getFee('2026-01-15')).id, payment(100));

  await editStudent(student, { feesTrackedFrom: '2026-03-01' }, '2026-03-20');
  assert.deepEqual(await getDates(), ['2026-01-15', '2026-03-15', '2026-04-15']); // paid one stays

  await editStudent(student, { feesTrackedFrom: '2026-02-01' }, '2026-03-20');
  assert.deepEqual(await getDates(), ['2026-01-15', '2026-02-15', '2026-03-15', '2026-04-15']);
});

test('a student with payments cannot be deleted; without payments the fees go too', options, async () => {
  const student = await addStudent('2026-01-31', '2026-01-31');
  const { id } = await getFee('2026-01-31');
  const paid = await recordPayment(id, payment(100));
  await cancelPayment(id, paid.payments[0].id, 'Mistake', '2026-01-31');
  await assert.rejects(deleteStudentAndFees(student), /payment history must be kept/);
  assert.equal((await getDates()).length, 2); // nothing was removed

  await FeeDue.updateMany({}, { payments: [] });
  await deleteStudentAndFees(student);
  assert.equal(await FeeDue.countDocuments(), 0);
  assert.equal(await Student.countDocuments(), 0);
});

test('unpaid fees for reminders never include paid fees', options, async () => {
  await addStudent('2026-01-15', '2026-03-20');
  await recordPayment((await getFee('2026-01-15')).id, payment(1500));
  await recordPayment((await getFee('2026-02-15')).id, payment(500));

  const fees = await getUnpaidFeesDueBy('2026-03-15');
  assert.deepEqual(fees.map((fee) => fee.dueDate), ['2026-02-15', '2026-03-15']);
  assert.equal(fees[0].student.name, 'Test Student');
});
