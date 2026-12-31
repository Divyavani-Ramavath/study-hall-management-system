// The one place that decides which cabins are occupied, and counts them.
// "Occupied" is never stored in the database, so it can never be out of date.
import Student from '../models/Student.js';

export const CABIN_STATUSES = ['Available', 'Occupied', 'Inactive'];

// Returns a Map: cabin id (as text) -> the Active student in it, as { id, name }.
// occupants.has(cabinId) tells whether a cabin is occupied.
export async function getCabinOccupants() {
  const students = await Student.find({ status: 'Active' }).select('name cabin');

  return new Map(
    students.map((student) => [String(student.cabin), { id: student.id, name: student.name }])
  );
}

// The status of one cabin. "occupants" is the Map from getCabinOccupants().
export function getCabinStatus(cabin, occupants) {
  if (occupants.has(cabin.id)) return 'Occupied';
  return cabin.isActive ? 'Available' : 'Inactive';
}

// How many cabins have each status
export function countCabins(cabins, occupants) {
  const counts = { total: cabins.length, available: 0, occupied: 0, inactive: 0 };
  for (const cabin of cabins) counts[getCabinStatus(cabin, occupants).toLowerCase()] += 1;
  return counts;
}

// "numeric" puts A-2 before A-10
export function compareCabinNumbers(a, b) {
  return a.cabinNumber.localeCompare(b.cabinNumber, 'en', { numeric: true });
}
