// The one place that decides which cabins are occupied.
// "Occupied" is never stored in the database, so it can never be out of date.
import Student from '../models/Student.js';

// Returns a Map: cabin id (as text) -> the Active student in it, as { id, name }.
// occupants.has(cabinId) tells whether a cabin is occupied.
export async function getCabinOccupants() {
  const students = await Student.find({ status: 'Active' }).select('name cabin');

  return new Map(
    students.map((student) => [String(student.cabin), { id: student.id, name: student.name }])
  );
}
