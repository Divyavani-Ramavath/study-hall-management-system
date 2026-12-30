// Asks from which date to track fees, for students added before fees existed.
// Run it with: npm run set-fee-start. Nothing is saved until you type "yes".
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import { MONTHLY_FEES } from '../config/fees.js';
import '../models/Cabin.js'; // needed by populate('cabin')
import FeeDue from '../models/FeeDue.js';
import Student from '../models/Student.js';
import { getDueDatesToCreate, getToday, isValidDate } from '../services/dateService.js';
import { syncStudentFees } from '../services/feeService.js';
import { ask, stop } from './terminal.js';

dotenv.config({ quiet: true });

// "2026-01-31" <-> "31/01/2026"
const toScreen = (date) => date.split('-').reverse().join('/');
const fromScreen = (text) => text.trim().split('/').reverse().join('-');

// Repeats the question until the answer is a real date (or empty, if that is allowed)
async function askDate(question, allowEmpty = false) {
  while (true) {
    const answer = await ask(question);
    if (allowEmpty && !answer.trim()) return null;
    if (isValidDate(fromScreen(answer))) return fromScreen(answer);
    console.log('Please type a real date like 31/01/2026.');
  }
}

await connectDB();
if (mongoose.connection.readyState !== 1) process.exit(1); // connectDB printed the reason

// Inactive students are left out: they get today's date when they become Active again
const students = await Student.find({ status: 'Active', feesTrackedFrom: null })
  .sort({ name: 1 })
  .populate('cabin');

if (students.length === 0) {
  console.log('Every active student already has a "Track fees from" date. Nothing to do.');
  process.exit(0);
}

console.log(`\n${students.length} active student(s) have no "Track fees from" date:\n`);
for (const student of students) {
  console.log(
    `  ${student.studentNumber}  ${student.name}  cabin ${student.cabin.cabinNumber}` +
      `  joined ${toScreen(student.joiningDate)}`
  );
}
console.log('\nFees due before the date you choose will not be created.');

const dateForAll = await askDate(
  'Date for all students (DD/MM/YYYY), or press Enter to choose for each one: ',
  true
);

for (const student of students) {
  const date = dateForAll ?? (await askDate(`${student.name} (${student.studentNumber}): `));
  // Never earlier than the joining date
  student.feesTrackedFrom = date > student.joiningDate ? date : student.joiningDate;
}

console.log('\nThis will be saved:\n');
const today = getToday();
for (const student of students) {
  const dates = getDueDatesToCreate(student.joiningDate, student.feesTrackedFrom, today);
  const alreadyDue = dates.filter((date) => date <= today).length;
  const amount = alreadyDue * MONTHLY_FEES[student.cabin.type];
  console.log(
    `  ${student.name}: from ${toScreen(student.feesTrackedFrom)}, ` +
      `${alreadyDue} fee(s) already due (Rs ${amount}), next due ${toScreen(dates.at(-1))}`
  );
}

const answer = await ask('\nType "yes" to save: ');
if (answer.trim().toLowerCase() !== 'yes') stop('Nothing was saved.');

await FeeDue.init(); // make sure the "one fee per due date" rule exists in MongoDB
for (const student of students) {
  await student.save();
  student.depopulate('cabin'); // back to the cabin's id
  await syncStudentFees(student);
}

console.log('Done. The fee records are created.');
process.exit(0);
