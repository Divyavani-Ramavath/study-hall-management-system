// Automated tests for the date functions. Run them with: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays,
  getDueDate,
  getDueDatesToCreate,
  getNextDueDate,
  getToday,
  isValidDate,
} from '../services/dateService.js';

// Which month the first fee is due in: see FIRST_FEE_DUE in config/fees.js
const ON_JOINING_DATE = 0;
const ONE_MONTH_LATER = 1;

// Due dates for the first few months after joining
function dueDates(joiningDate, count) {
  return Array.from({ length: count }, (_, index) => getDueDate(joiningDate, index + 1));
}

test('normal day: same day every month, also into a new year', () => {
  assert.deepEqual(dueDates('2026-11-15', 3), ['2026-12-15', '2027-01-15', '2027-02-15']);
});

test('joining on the 29th', () => {
  assert.deepEqual(dueDates('2026-01-29', 2), ['2026-02-28', '2026-03-29']);
  assert.deepEqual(dueDates('2028-01-29', 2), ['2028-02-29', '2028-03-29']); // leap year
});

test('joining on the 30th', () => {
  assert.deepEqual(dueDates('2026-01-30', 3), ['2026-02-28', '2026-03-30', '2026-04-30']);
  assert.deepEqual(dueDates('2028-01-30', 2), ['2028-02-29', '2028-03-30']); // leap year
});

test('joining on the 31st returns to the 31st after a shorter month', () => {
  assert.deepEqual(dueDates('2026-01-31', 4), [
    '2026-02-28',
    '2026-03-31',
    '2026-04-30',
    '2026-05-31',
  ]);
  assert.deepEqual(dueDates('2028-01-31', 2), ['2028-02-29', '2028-03-31']); // leap year
});

test('joining on 29 February of a leap year', () => {
  assert.equal(getDueDate('2028-02-29', 1), '2028-03-29');
  assert.equal(getDueDate('2028-02-29', 12), '2029-02-28');
  assert.equal(getDueDate('2028-02-29', 48), '2032-02-29');
});

test('joining in December: the next month is January', () => {
  assert.equal(getDueDate('2026-12-31', 1), '2027-01-31');
  assert.equal(getDueDate('2026-12-31', 12), '2027-12-31');
});

test('the first fee is due on the joining date, or one month later', () => {
  assert.equal(getNextDueDate('2026-01-31', '2026-01-31', ON_JOINING_DATE), '2026-01-31');
  assert.equal(getNextDueDate('2026-01-31', '2026-01-31', ONE_MONTH_LATER), '2026-02-28');
});

test('next due date can be today', () => {
  assert.equal(getNextDueDate('2026-01-31', '2026-02-28'), '2026-02-28');
  assert.equal(getNextDueDate('2026-01-15', '2026-06-15'), '2026-06-15');
});

test('next due date moves to next month once it has passed', () => {
  assert.equal(getNextDueDate('2026-01-31', '2026-03-01'), '2026-03-31');
  assert.equal(getNextDueDate('2026-01-15', '2026-06-16'), '2026-07-15');
  assert.equal(getNextDueDate('2026-01-15', '2026-12-16'), '2027-01-15');
});

test('joining in the future', () => {
  assert.equal(getNextDueDate('2027-05-31', '2026-12-30', ON_JOINING_DATE), '2027-05-31');
  assert.equal(getNextDueDate('2027-05-31', '2026-12-30', ONE_MONTH_LATER), '2027-06-30');
});

test('fees to create: all up to today, plus the next one', () => {
  assert.deepEqual(getDueDatesToCreate('2026-01-31', '2026-01-31', '2026-03-31', ON_JOINING_DATE), [
    '2026-01-31',
    '2026-02-28',
    '2026-03-31',
    '2026-04-30',
  ]);
  // Joined long ago, but fees are tracked from March only
  assert.deepEqual(getDueDatesToCreate('2020-01-15', '2026-03-01', '2026-04-20', ON_JOINING_DATE), [
    '2026-03-15',
    '2026-04-15',
    '2026-05-15',
  ]);
});

test('adding days goes over the end of a month and a year', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-12-30', 7), '2027-01-06');
});

test('only real dates are valid', () => {
  assert.equal(isValidDate('2028-02-29'), true);
  for (const bad of ['2026-02-29', '2026-04-31', '2026-13-01', '31/01/2026', '0026-01-01', '', 5]) {
    assert.equal(isValidDate(bad), false, String(bad));
  }
});

test('today is the date in India, not in UTC', (t) => {
  // 19:00 UTC on 30 January is already 00:30 on 31 January in India
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 30, 19, 0) });
  assert.equal(getToday(), '2026-01-31');
});
