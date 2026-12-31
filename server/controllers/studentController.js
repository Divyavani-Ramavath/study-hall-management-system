// Lists, creates, updates and deletes students.
import mongoose from 'mongoose';
import Cabin from '../models/Cabin.js';
import Student from '../models/Student.js';
import { MONTHLY_FEES } from '../config/fees.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getStudentNextDueDate, getToday, isValidDate } from '../services/dateService.js';
import {
  chooseFeesTrackedFrom,
  deleteStudentAndFees,
  hasPayments,
  syncStudentFees,
  updateFeesAfterEdit,
} from '../services/feeService.js';
import { getPagePosition, readPage, readText } from '../services/inputHelpers.js';
import { findStudents, getStudentFilter, STUDENT_STATUSES } from '../services/listFilters.js';
import { getCabinOccupants } from '../services/occupancyService.js';

// ---------- Helpers ----------

// Turns a database student (with its cabin filled in) into what the browser receives
function formatStudent(student) {
  const { cabin } = student;

  return {
    id: student.id,
    name: student.name,
    studentNumber: student.studentNumber,
    mobileNumber: student.mobileNumber,
    cabin: cabin && {
      id: cabin.id,
      cabinNumber: cabin.cabinNumber,
      type: cabin.type,
      floor: cabin.floor,
    },
    monthlyFee: cabin ? MONTHLY_FEES[cabin.type] : null,
    joiningDate: student.joiningDate,
    feesTrackedFrom: student.feesTrackedFrom, // null = not chosen yet
    nextDueDate: getStudentNextDueDate(student),
    status: student.status,
    whatsappConsent: student.whatsappConsent,
    createdAt: student.createdAt,
    updatedAt: student.updatedAt,
  };
}

// "98765 43210" or "+91 98765-43210" -> "+919876543210"
function readMobileNumber(value) {
  const digits = typeof value === 'string' ? value.replace(/[\s-]/g, '') : '';
  // Indian mobile numbers have 10 digits and start with 6, 7, 8 or 9
  const match = digits.match(/^(?:\+91)?([6-9]\d{9})$/);
  if (!match) throw httpError(400, 'Enter a valid Indian mobile number: 10 digits, or +91 first');
  return `+91${match[1]}`;
}

// Checks the data sent by the browser and returns only the fields we allow.
// Anything else, such as a monthlyFee, is ignored. The cabin is checked in chooseCabin,
// and feesTrackedFrom in readTrackedFrom.
function readStudentInput(body) {
  const { name, studentNumber, mobileNumber, joiningDate, status, whatsappConsent } = body ?? {};

  const input = {
    name: readText(name, 'Name', 100),
    studentNumber: readText(studentNumber, 'Student number', 20),
    mobileNumber: readMobileNumber(mobileNumber),
  };

  if (!isValidDate(joiningDate)) {
    throw httpError(400, 'Joining date must be a real date from 2000 to 2100 (YYYY-MM-DD)');
  }
  input.joiningDate = joiningDate;

  // The next two are optional. When updating, a missing field keeps its old value.
  if (status !== undefined) {
    if (!STUDENT_STATUSES.includes(status)) {
      throw httpError(400, `Status must be one of: ${STUDENT_STATUSES.join(', ')}`);
    }
    input.status = status;
  }
  if (whatsappConsent !== undefined) {
    if (typeof whatsappConsent !== 'boolean') {
      throw httpError(400, 'whatsappConsent must be true or false');
    }
    input.whatsappConsent = whatsappConsent;
  }

  return input;
}

// Optional: undefined means "not sent"
function readTrackedFrom(value) {
  if (value !== undefined && !isValidDate(value)) {
    throw httpError(400, '"Track fees from" must be a real date from 2000 to 2100 (YYYY-MM-DD)');
  }
  return value;
}

// Sets the student's cabin, following the rules for Active and Inactive students
async function chooseCabin(student, cabinId) {
  if (student.status === 'Inactive') {
    student.cabin = null; // release the cabin
    return;
  }

  // Not sent, or the same cabin as before: nothing to check
  const currentId = student.cabin ? String(student.cabin) : null;
  if (currentId && (cabinId === undefined || cabinId === currentId)) return;

  if (!cabinId) throw httpError(400, 'An active student must have a cabin');
  if (!mongoose.isObjectIdOrHexString(cabinId)) throw httpError(400, 'Invalid cabin id');

  const cabin = await Cabin.findById(cabinId);
  if (!cabin) throw httpError(404, 'The chosen cabin does not exist');
  if (!cabin.isActive) throw httpError(409, `Cabin ${cabin.cabinNumber} is inactive`);

  const occupants = await getCabinOccupants();
  if (occupants.has(cabin.id)) {
    throw httpError(409, `Cabin ${cabin.cabinNumber} is already occupied`);
  }

  student.cabin = cabin.id;
}

export async function findStudent(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw httpError(400, 'Invalid student id');

  const student = await Student.findById(id);
  if (!student) throw httpError(404, 'Student not found');
  return student;
}

async function saveStudent(student) {
  try {
    await student.save();
  } catch (error) {
    // 11000 is MongoDB's code for a duplicate value. keyPattern tells which index refused it.
    if (error.code === 11000 && error.keyPattern?.cabin) {
      throw httpError(409, 'This cabin was just given to another student. Choose another cabin.');
    }
    if (error.code === 11000) {
      throw httpError(409, `Student number "${student.studentNumber}" already exists`);
    }
    throw error;
  }
}

// ---------- Routes ----------

// GET /api/students?search=ravi&status=Active&type=AC&group=Overdue&page=1&limit=10
export async function listStudents(req, res) {
  const { page: requestedPage, limit } = readPage(req.query);
  const filter = await getStudentFilter(req.query);

  const total = await Student.countDocuments(filter);
  // If the last page has disappeared (its last student was deleted), show the new last page
  const { page, totalPages, skip } = getPagePosition(requestedPage, limit, total);

  const students = await findStudents(filter).skip(skip).limit(limit);

  res.json({ students: students.map(formatStudent), total, page, totalPages });
}

// GET /api/students/:id
export async function getStudent(req, res) {
  const student = await findStudent(req.params.id);
  res.json(formatStudent(await student.populate('cabin')));
}

// POST /api/students
export async function createStudent(req, res) {
  const student = new Student(readStudentInput(req.body));
  chooseFeesTrackedFrom(student, readTrackedFrom(req.body.feesTrackedFrom), null);
  await chooseCabin(student, req.body.cabinId);
  await saveStudent(student);
  await syncStudentFees(student); // create the fee records
  res.status(201).json(formatStudent(await student.populate('cabin')));
}

// PUT /api/students/:id
export async function updateStudent(req, res) {
  const student = await findStudent(req.params.id);
  const input = readStudentInput(req.body);
  const trackedFrom = readTrackedFrom(req.body.feesTrackedFrom);
  // The old values, to see later what has changed
  const before = {
    status: student.status,
    joiningDate: student.joiningDate,
    feesTrackedFrom: student.feesTrackedFrom,
  };

  if (input.joiningDate !== before.joiningDate && (await hasPayments(student._id))) {
    throw httpError(
      409,
      'The joining date cannot be changed because this student has payments. It decides all due dates.'
    );
  }

  student.set(input);
  chooseFeesTrackedFrom(student, trackedFrom, before);
  await chooseCabin(student, req.body.cabinId);
  await saveStudent(student);
  await updateFeesAfterEdit(student, before);
  res.json(formatStudent(await student.populate('cabin')));
}

// DELETE /api/students/:id
export async function deleteStudent(req, res) {
  const student = await findStudent(req.params.id);
  await deleteStudentAndFees(student); // refuses if there are payments
  res.json({ message: 'Student deleted' });
}
