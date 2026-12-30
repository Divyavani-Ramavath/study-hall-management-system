// Lists, creates, updates and deletes students.
import mongoose from 'mongoose';
import Cabin from '../models/Cabin.js';
import Student from '../models/Student.js';
import { MONTHLY_FEES } from '../config/fees.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getNextDueDate, isValidDate } from '../services/dateService.js';
import { getCabinOccupants } from '../services/occupancyService.js';

const TYPES = Object.keys(MONTHLY_FEES);
const STATUSES = ['Active', 'Inactive'];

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
    nextDueDate: student.status === 'Active' ? getNextDueDate(student.joiningDate) : null,
    status: student.status,
    whatsappConsent: student.whatsappConsent,
    createdAt: student.createdAt,
    updatedAt: student.updatedAt,
  };
}

function readText(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim()) throw httpError(400, `${label} is required`);
  if (value.trim().length > maxLength) {
    throw httpError(400, `${label} can have at most ${maxLength} characters`);
  }
  return value.trim();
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
// Anything else, such as a monthlyFee, is ignored. The cabin is checked in chooseCabin.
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
    if (!STATUSES.includes(status)) {
      throw httpError(400, `Status must be one of: ${STATUSES.join(', ')}`);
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

async function findStudent(id) {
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

// Some characters, such as . and *, have a special meaning in a search pattern.
// A backslash in front makes them ordinary characters again.
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Reads a whole number of 1 or more from the URL
function readPositiveNumber(value, label) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,8}$/.test(value)) {
    throw httpError(400, `${label} must be a whole number of 1 or more`);
  }
  return Number(value);
}

// ---------- Routes ----------

// GET /api/students?search=ravi&status=Active&type=AC&page=1&limit=10
export async function listStudents(req, res) {
  const { search = '', status = '', type = '' } = req.query;
  const requestedPage = readPositiveNumber(req.query.page ?? '1', 'Page');
  const limit = Math.min(readPositiveNumber(req.query.limit ?? '10', 'Limit'), 100);

  // "\0" is an invisible character that MongoDB does not accept in a search
  if (typeof search !== 'string' || search.length > 100 || search.includes('\0')) {
    throw httpError(400, 'Search must be text of at most 100 characters');
  }
  if (status !== '' && !STATUSES.includes(status)) {
    throw httpError(400, `Status must be one of: ${STATUSES.join(', ')}`);
  }
  if (type !== '' && !TYPES.includes(type)) {
    throw httpError(400, `Type must be one of: ${TYPES.join(', ')}`);
  }

  // Build the database filter step by step. All parts must match.
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.cabin = { $in: await Cabin.find({ type }).distinct('_id') };
  if (search.trim()) {
    const pattern = new RegExp(escapeRegex(search.trim()), 'i'); // i = ignore upper/lower case
    const cabinIds = await Cabin.find({ cabinNumber: pattern }).distinct('_id');
    filter.$or = [{ name: pattern }, { studentNumber: pattern }, { cabin: { $in: cabinIds } }];
  }

  const total = await Student.countDocuments(filter);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  // If the last page has disappeared (its last student was deleted), show the new last page
  const page = Math.min(requestedPage, totalPages);

  const students = await Student.find(filter)
    .collation({ locale: 'en' }) // sort "anil" next to "Anil"
    .sort({ name: 1, _id: 1 }) // _id keeps the order fixed when names are equal
    .skip((page - 1) * limit)
    .limit(limit)
    .populate('cabin');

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
  await chooseCabin(student, req.body.cabinId);
  await saveStudent(student);
  res.status(201).json(formatStudent(await student.populate('cabin')));
}

// PUT /api/students/:id
export async function updateStudent(req, res) {
  const student = await findStudent(req.params.id);
  student.set(readStudentInput(req.body));
  await chooseCabin(student, req.body.cabinId);
  await saveStudent(student);
  res.json(formatStudent(await student.populate('cabin')));
}

// DELETE /api/students/:id
export async function deleteStudent(req, res) {
  const student = await findStudent(req.params.id);
  await student.deleteOne();
  res.json({ message: 'Student deleted' });
}
