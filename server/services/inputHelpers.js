// Small checks for data sent by the browser, shared by the controllers.
import { httpError } from '../middleware/errorMiddleware.js';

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
