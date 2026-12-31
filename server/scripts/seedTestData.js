// Fills a TEST database with 1,000 made-up students and 2 years of fees,
// to check that the app stays quick. The README shows how to run it.
// It deletes what is in that database first, so it refuses to run on any other one.
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import { MONTHLY_FEES } from '../config/fees.js';
import Cabin from '../models/Cabin.js';
import FeeDue, { PAYMENT_METHODS } from '../models/FeeDue.js';
import Notification from '../models/Notification.js';
import Student from '../models/Student.js';
import { addDays, getDueDatesToCreate, getToday } from '../services/dateService.js';
import { stop } from './terminal.js';

const SEED_DATABASE = 'study_hall_seed_test';
const STUDENTS = 1000;
const INACTIVE_STUDENTS = 80;
const NOTIFICATIONS = 2000;

dotenv.config({ quiet: true });

// First check, before even connecting
if (process.env.DB_NAME !== SEED_DATABASE) {
  stop(`Refused: this script only runs with DB_NAME set to "${SEED_DATABASE}". Nothing was changed.`);
}

await connectDB();
if (mongoose.connection.readyState !== 1) process.exit(1); // connectDB printed the reason

// Second check: the database we are really connected to
if (mongoose.connection.name !== SEED_DATABASE) {
  stop(`Refused: connected to "${mongoose.connection.name}". Nothing was changed.`);
}

// Like Math.random(), but the numbers are the same in every run
let seed = 42;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
const pick = (list) => list[Math.floor(random() * list.length)];

const FIRST_NAMES = ['Asha', 'Ravi', 'Meena', 'Kiran', 'Divya', 'Arjun', 'లక్ష్మి', 'राहुल', 'கவிதா'];
const LAST_NAMES = ['Rao', 'Sharma', 'Reddy', 'Iyer', 'Khan', 'Das', 'Patel', 'Nair'];

console.log(`Filling "${SEED_DATABASE}". This can take a minute or two...`);

const models = [Cabin, Student, FeeDue, Notification];
await Promise.all(models.map((model) => model.init())); // create the indexes
await Promise.all(models.map((model) => model.deleteMany())); // admins are kept

const today = getToday();

// ---------- Cabins and students ----------

const cabins = await Cabin.insertMany(
  Array.from({ length: STUDENTS }, (_, i) => ({
    cabinNumber: `C-${i + 1}`,
    type: i % 5 < 2 ? 'AC' : 'NON_AC',
    floor: String(Math.floor(i / 100) + 1),
    isActive: i < STUDENTS - 10,
  }))
);

const students = await Student.insertMany(
  Array.from({ length: STUDENTS }, (_, i) => {
    const isActive = i < STUDENTS - INACTIVE_STUDENTS;
    const joiningDate = addDays(today, -(700 + Math.floor(random() * 31))); // about 2 years ago

    return {
      name: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
      studentNumber: `S-${i + 1}`,
      mobileNumber: `+91${6000000000 + i}`,
      cabin: isActive ? cabins[i]._id : null,
      joiningDate,
      feesTrackedFrom: joiningDate,
      status: isActive ? 'Active' : 'Inactive',
      whatsappConsent: false, // so the app can never send a message to these numbers
    };
  })
);

// ---------- Fees and payments ----------

let requestNumber = 0;
function makePayment(amount, dueDate, cancelled = false) {
  requestNumber += 1;
  const date = addDays(dueDate, Math.floor(random() * 12) - 3); // 3 days early to 8 days late

  return {
    amount,
    date: date > today ? today : date,
    method: pick(PAYMENT_METHODS),
    requestId: `seed-${requestNumber}`,
    cancelled,
    ...(cancelled && { cancelReason: 'Typing mistake', cancelledOn: today }),
  };
}

const fees = students.flatMap((student, i) => {
  const dueDates = getDueDatesToCreate(student.joiningDate, student.feesTrackedFrom, today);
  const wasDue = dueDates.filter((date) => date <= today);
  const amount = MONTHLY_FEES[cabins[i].type];

  return (student.status === 'Active' ? dueDates : wasDue).map((dueDate) => {
    // Older fees are nearly always paid, the newest ones less often
    const chance = dueDate > today ? 0.05 : dueDate > addDays(today, -31) ? 0.8 : 0.998;
    const isSplit = random() < 0.1;
    const payments = [];
    // A wrong payment that was cancelled. The correct one follows below.
    if (dueDate <= today && random() < 0.02) payments.push(makePayment(amount, dueDate, true));
    if (random() < chance) {
      payments.push(makePayment(isSplit ? amount / 2 : amount, dueDate));
      if (isSplit && random() < chance) payments.push(makePayment(amount / 2, dueDate));
    }

    return {
      student: student._id,
      dueDate,
      amount,
      cabinNumber: cabins[i].cabinNumber,
      cabinType: cabins[i].type,
      payments,
    };
  });
});

for (let i = 0; i < fees.length; i += 5000) {
  await FeeDue.insertMany(fees.slice(i, i + 5000));
}

// ---------- Reminder history (only records, nothing is sent) ----------

const savedFees = await FeeDue.find({ dueDate: { $lte: today } })
  .sort({ dueDate: -1 })
  .limit(NOTIFICATIONS);

await Notification.insertMany(
  savedFees.map((fee, i) => {
    const student = students.find((item) => item._id.equals(fee.student));
    const isLive = i % 4 !== 0;

    return {
      student: fee.student,
      feeDue: fee._id,
      mobileNumber: student.mobileNumber,
      studentName: student.name,
      cabinNumber: fee.cabinNumber,
      remainingAmount: fee.amount,
      dueDate: fee.dueDate,
      text: 'Made-up reminder',
      type: 'Automatic',
      reminderDay: 0,
      scheduledDate: fee.dueDate,
      mode: isLive ? 'live' : 'test',
      status: isLive ? pick(['Sent', 'Delivered', 'Read', 'Read', 'Failed', 'Unknown']) : 'Simulated',
      createdAt: new Date(`${fee.dueDate}T10:00:00+05:30`),
    };
  })
);

console.log(
  `Done: ${cabins.length} cabins, ${students.length} students, ${fees.length} fees, ` +
    `${savedFees.length} reminders.`
);
process.exit(0);
