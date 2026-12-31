// Turns the filters from the URL into database conditions.
// The list pages and the reports share them, so both always find the same records.
import mongoose from 'mongoose';
import Cabin from '../models/Cabin.js';
import { NOTIFICATION_STATUSES } from '../models/Notification.js';
import Student from '../models/Student.js';
import { MONTHLY_FEES } from '../config/fees.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getToday } from './dateService.js';
import { getStudentGroups, STUDENT_GROUPS } from './figuresService.js';
import { readChoice, readDate, readSearch } from './inputHelpers.js';

export const CABIN_TYPES = Object.keys(MONTHLY_FEES);
export const STUDENT_STATUSES = ['Active', 'Inactive'];

// One database filter in which every condition must match
export function matchAll(conditions) {
  return conditions.length > 0 ? { $and: conditions } : {};
}

// ?search=ravi&status=Active&type=AC&group=Overdue
export async function getStudentFilter(query, today = getToday()) {
  const status = readChoice(query.status, STUDENT_STATUSES, 'Status');
  const type = readChoice(query.type, CABIN_TYPES, 'Type');
  const group = readChoice(query.group, STUDENT_GROUPS, 'Group');
  const search = readSearch(query.search);

  // Build the database filter step by step. All parts must match.
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.cabin = { $in: await Cabin.find({ type }).distinct('_id') };
  if (group) filter._id = { $in: (await getStudentGroups(today))[group] };
  if (search) {
    const cabinIds = await Cabin.find({ cabinNumber: search }).distinct('_id');
    filter.$or = [{ name: search }, { studentNumber: search }, { cabin: { $in: cabinIds } }];
  }
  return filter;
}

// Students in the order of their names, with the cabin filled in
export function findStudents(filter) {
  return Student.find(filter)
    .collation({ locale: 'en' }) // sort "anil" next to "Anil"
    .sort({ name: 1, _id: 1 }) // _id keeps the order fixed when names are equal
    .populate('cabin');
}

// Finds fees by student name, student number or cabin number
export async function getFeeSearchConditions(text) {
  const search = readSearch(text);
  if (!search) return [];

  const studentIds = await Student.find({
    $or: [{ name: search }, { studentNumber: search }],
  }).distinct('_id');
  return [{ $or: [{ student: { $in: studentIds } }, { cabinNumber: search }] }];
}

// ?search=ravi&status=Failed&from=2026-01-01&to=2026-01-31&studentId=...
export async function getNotificationFilter(query) {
  const { from = '', to = '', studentId = '' } = query;
  const status = readChoice(query.status, NOTIFICATION_STATUSES, 'Status');
  const search = readSearch(query.search);
  const filter = {};

  if (status) filter.status = status;
  if (studentId !== '') {
    if (!mongoose.isObjectIdOrHexString(studentId)) throw httpError(400, 'Invalid student id');
    filter.student = new mongoose.Types.ObjectId(studentId);
  }
  // createdAt is a moment in time, so say which moment a day starts and ends in India (+05:30)
  if (from !== '' || to !== '') filter.createdAt = {};
  if (from !== '') filter.createdAt.$gte = new Date(`${readDate(from, 'From')}T00:00:00+05:30`);
  if (to !== '') filter.createdAt.$lte = new Date(`${readDate(to, 'To')}T23:59:59.999+05:30`);
  if (search) {
    const studentIds = await Student.find({ studentNumber: search }).distinct('_id');
    filter.$or = [{ studentName: search }, { student: { $in: studentIds } }];
  }
  return filter;
}
