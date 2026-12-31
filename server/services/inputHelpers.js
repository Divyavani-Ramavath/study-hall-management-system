// Small checks for data sent by the browser, shared by the controllers.
import { httpError } from '../middleware/errorMiddleware.js';
import { isValidDate } from './dateService.js';

export function readText(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim()) throw httpError(400, `${label} is required`);
  if (value.trim().length > maxLength) {
    throw httpError(400, `${label} can have at most ${maxLength} characters`);
  }
  return value.trim();
}

// Reads a whole number of 1 or more from the URL
export function readPositiveNumber(value, label) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,8}$/.test(value)) {
    throw httpError(400, `${label} must be a whole number of 1 or more`);
  }
  return Number(value);
}

// Turns search text into a pattern for MongoDB, or null if there is nothing to search for
export function readSearch(value = '') {
  // "\0" is an invisible character that MongoDB does not accept in a search
  if (typeof value !== 'string' || value.length > 100 || value.includes('\0')) {
    throw httpError(400, 'Search must be text of at most 100 characters');
  }
  if (!value.trim()) return null;

  // Some characters, such as . and *, have a special meaning in a pattern.
  // A backslash in front makes them ordinary characters again.
  const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(escaped, 'i'); // i = ignore upper/lower case
}

// Reads one of the allowed values, or '' if the filter is not used
export function readChoice(value = '', choices, label) {
  if (value !== '' && !choices.includes(value)) {
    throw httpError(400, `${label} must be one of: ${choices.join(', ')}`);
  }
  return value;
}

export function readDate(value, label) {
  if (!isValidDate(value)) throw httpError(400, `${label} must be a real date (YYYY-MM-DD)`);
  return value;
}

export function readMonth(value, label) {
  if (!isValidDate(`${value}-01`)) throw httpError(400, `${label} must look like 2026-01`);
  return value;
}

// ---------- Pages of a list ----------

export function readPage({ page = '1', limit = '10' }) {
  return {
    page: readPositiveNumber(page, 'Page'),
    limit: Math.min(readPositiveNumber(limit, 'Limit'), 100),
  };
}

// skip = how many records come before this page.
// If the asked page is after the last one, the last one is used.
export function getPagePosition(requestedPage, limit, total) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(requestedPage, totalPages);
  return { page, totalPages, skip: (page - 1) * limit };
}
