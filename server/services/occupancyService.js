// The one place that decides which cabins are occupied.
// "Occupied" is never stored in the database, so it can never be out of date.

// Returns a Set with the ids (as text) of all occupied cabins.
// PHASE 4: replace the empty Set with the cabin ids of all active students.
export async function getOccupiedCabinIds() {
  return new Set();
}
