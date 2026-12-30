// Creates and updates fee records, and records payments.
// "today" can be passed in, so that the automated tests can try any date.
import Cabin from '../models/Cabin.js';
import FeeDue from '../models/FeeDue.js';
import Student from '../models/Student.js';
import { MONTHLY_FEES } from '../config/fees.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getDueDatesToCreate, getToday } from './dateService.js';
import { getPaidAmount, IS_UNPAID, NOTHING_PAID, PAID_AMOUNT } from './feeStatus.js';

// ---------- Creating and updating fee records ----------

// Brings one student's fee records up to date. Safe to run any number of times.
export async function syncStudentFees(student, today = getToday()) {
  if (student.status === 'Inactive') {
    // Fees that are already due stay. Future ones are no longer needed.
    await removeUnpaidFees({ student: student._id, dueDate: { $gt: today } });
    return;
  }

  // The admin has not chosen a start date yet (students from before Phase 5)
  if (!student.feesTrackedFrom) return;

  const cabin = await Cabin.findById(student.cabin);
  const cabinValues = {
    amount: MONTHLY_FEES[cabin.type],
    cabinNumber: cabin.cabinNumber,
    cabinType: cabin.type,
  };

  // 1. Create the records that do not exist yet
  const existingDates = await FeeDue.find({ student: student._id }).distinct('dueDate');
  const missing = getDueDatesToCreate(student.joiningDate, student.feesTrackedFrom, today)
    .filter((dueDate) => !existingDates.includes(dueDate))
    .map((dueDate) => ({ student: student._id, dueDate, ...cabinValues }));

  try {
    await FeeDue.insertMany(missing, { ordered: false }); // false = continue after a duplicate
  } catch (error) {
    // 11000 = duplicate: the same work ran twice at the same moment, so the record exists
    if (error.code !== 11000) throw error;
  }

  // 2. The student may have moved to another cabin: update future fees with nothing paid
  await FeeDue.updateMany(
    {
      student: student._id,
      dueDate: { $gt: today, $gte: student.feesTrackedFrom },
      ...NOTHING_PAID,
    },
    cabinValues
  );
}

// Runs when the server starts and every night
export async function syncAllFees(today = getToday()) {
  const students = await Student.find();

  for (const student of students) {
    try {
      await syncStudentFees(student, today);
    } catch (error) {
      // One problem must not stop the fees of the other students
      console.error(`Could not update the fees of student ${student.studentNumber}:`, error);
    }
  }

  return {
    checked: students.length,
    withoutStartDate: students.filter((s) => s.status === 'Active' && !s.feesTrackedFrom).length,
  };
}

// Removes the matching fees that have no payments.
async function removeUnpaidFees(filter) {
  await FeeDue.deleteMany({ ...filter, payments: { $size: 0 } });
  // A fee with only cancelled payments must keep its history, so nothing is charged for it instead
  await FeeDue.updateMany({ ...filter, ...NOTHING_PAID }, { amount: 0 });
}

// ---------- When a student is edited ----------

// Sets student.feesTrackedFrom. "sent" is the date from the form, if there is one.
// "before" holds the old values of the student, or null for a new student.
export function chooseFeesTrackedFrom(student, sent, before, today = getToday()) {
  const { joiningDate } = student;

  if (before?.status === 'Inactive' && student.status === 'Active') {
    // Reactivated: do not charge for the inactive months
    student.feesTrackedFrom = today > joiningDate ? today : joiningDate;
  } else if (sent !== undefined) {
    if (sent < joiningDate) {
      throw httpError(400, '"Track fees from" cannot be before the joining date');
    }
    student.feesTrackedFrom = sent;
  } else if (!before) {
    student.feesTrackedFrom = joiningDate;
  } else if (
    before.feesTrackedFrom &&
    (before.feesTrackedFrom === before.joiningDate || before.feesTrackedFrom < joiningDate)
  ) {
    student.feesTrackedFrom = joiningDate; // follow the changed joining date
  }
}

// Updates the fees after a student was edited
export async function updateFeesAfterEdit(student, before, today = getToday()) {
  const stayedActive = before.status === 'Active' && student.status === 'Active';

  if (stayedActive && before.feesTrackedFrom) {
    const dueDate = { $gte: before.feesTrackedFrom };

    if (student.joiningDate !== before.joiningDate) {
      // All due dates change (only possible without payments): start again
      await removeUnpaidFees({ student: student._id, dueDate });
    } else if (student.feesTrackedFrom > before.feesTrackedFrom) {
      // Tracking starts later: remove the fees before the new date
      dueDate.$lt = student.feesTrackedFrom;
      await removeUnpaidFees({ student: student._id, dueDate });
    }
  }

  await syncStudentFees(student, today);
}

// Cancelled payments count too, because the payment history must never be lost
export async function hasPayments(studentId) {
  return Boolean(await FeeDue.exists({ student: studentId, 'payments.0': { $exists: true } }));
}

// Deletes a student and their fees, but only if no payment was ever recorded
export async function deleteStudentAndFees(student) {
  // Deleting only fees without payments keeps a payment safe that arrives at this very moment
  if (!(await hasPayments(student._id))) {
    await FeeDue.deleteMany({ student: student._id, payments: { $size: 0 } });
  }
  if (await hasPayments(student._id)) {
    throw httpError(
      409,
      'This student has payments, and payment history must be kept. Mark the student Inactive instead.'
    );
  }
  await student.deleteOne();
}

// ---------- Payments ----------

// payment = { amount, date, method, note, requestId }, already checked by the controller
export async function recordPayment(feeId, payment) {
  // The check and the change are one database step. So when two payments arrive
  // at the same moment, the second one is checked against the new total.
  const fee = await FeeDue.findOneAndUpdate(
    {
      _id: feeId,
      'payments.requestId': { $ne: payment.requestId },
      $expr: { $lte: [{ $add: [PAID_AMOUNT, payment.amount] }, '$amount'] },
    },
    { $push: { payments: payment } },
    { returnDocument: 'after', runValidators: true }
  );
  if (fee) return fee;

  // Nothing was changed. Find out why.
  const current = await FeeDue.findById(feeId);
  if (!current) throw httpError(404, 'Fee not found');

  const earlier = current.payments.find((item) => item.requestId === payment.requestId);
  if (earlier) {
    const isSame = ['amount', 'date', 'method', 'note'].every((key) => earlier[key] === payment[key]);
    if (isSame) return current; // double click: already recorded, so nothing more to do
    throw httpError(409, 'This form already recorded a payment. Close it and check the list.');
  }

  const remaining = current.amount - getPaidAmount(current);
  throw httpError(
    409,
    remaining > 0
      ? `Only ₹${remaining.toLocaleString('en-IN')} is left to pay`
      : 'This fee is already fully paid'
  );
}

export async function cancelPayment(feeId, paymentId, reason, today = getToday()) {
  // Also one database step, so a payment cannot be cancelled twice
  const fee = await FeeDue.findOneAndUpdate(
    { _id: feeId, payments: { $elemMatch: { _id: paymentId, cancelled: false } } },
    {
      // "$" stands for the payment that was found
      'payments.$.cancelled': true,
      'payments.$.cancelReason': reason,
      'payments.$.cancelledOn': today,
    },
    { returnDocument: 'after' }
  );

  if (!fee) {
    const current = await FeeDue.findById(feeId);
    if (!current?.payments.id(paymentId)) throw httpError(404, 'Payment not found');
    throw httpError(409, 'This payment is already cancelled');
  }

  // A future fee is unpaid again: it may need the amount of the student's current cabin
  await syncStudentFees(await Student.findById(fee.student), today);
  return FeeDue.findById(feeId);
}

// ---------- For Phase 6 (reminders) ----------

// Fees due on or before the date that still have money left to pay, oldest first.
// Each fee has its student filled in. Inactive students with old unpaid fees are included.
export async function getUnpaidFeesDueBy(date) {
  return FeeDue.find({ dueDate: { $lte: date }, ...IS_UNPAID })
    .sort({ dueDate: 1, _id: 1 })
    .populate('student');
}
