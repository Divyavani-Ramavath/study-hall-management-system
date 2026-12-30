// Lists, creates, updates and deletes cabins.
import mongoose from 'mongoose';
import Cabin from '../models/Cabin.js';
import { MONTHLY_FEES } from '../config/fees.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { getCabinOccupants } from '../services/occupancyService.js';

const TYPES = Object.keys(MONTHLY_FEES);
const STATUSES = ['Available', 'Occupied', 'Inactive'];

// ---------- Helpers ----------

function getStatus(cabin, occupants) {
  if (occupants.has(cabin.id)) return 'Occupied';
  return cabin.isActive ? 'Available' : 'Inactive';
}

// Turns a database cabin into what the browser receives
function formatCabin(cabin, occupants) {
  return {
    id: cabin.id,
    cabinNumber: cabin.cabinNumber,
    type: cabin.type,
    floor: cabin.floor,
    isActive: cabin.isActive,
    monthlyFee: MONTHLY_FEES[cabin.type],
    status: getStatus(cabin, occupants),
    student: occupants.get(cabin.id) ?? null, // who is in it: { id, name } or null
    createdAt: cabin.createdAt,
    updatedAt: cabin.updatedAt,
  };
}

// Checks the data sent by the browser and returns only the fields we allow.
// Anything else, such as a monthlyFee, is ignored.
function readCabinInput(body) {
  const { cabinNumber, type, floor, isActive } = body ?? {};
  const input = {};

  if (typeof cabinNumber !== 'string' || !cabinNumber.trim()) {
    throw httpError(400, 'Cabin number is required');
  }
  if (cabinNumber.trim().length > 20) {
    throw httpError(400, 'Cabin number can have at most 20 characters');
  }
  input.cabinNumber = cabinNumber;

  if (!TYPES.includes(type)) throw httpError(400, `Type must be one of: ${TYPES.join(', ')}`);
  input.type = type;

  // The next two are optional. When updating, a missing field keeps its old value.
  if (floor !== undefined) {
    if (typeof floor !== 'string') throw httpError(400, 'Floor must be text');
    if (floor.trim().length > 30) throw httpError(400, 'Floor can have at most 30 characters');
    input.floor = floor;
  }
  if (isActive !== undefined) {
    if (typeof isActive !== 'boolean') throw httpError(400, 'isActive must be true or false');
    input.isActive = isActive;
  }

  return input;
}

async function findCabin(id) {
  if (!mongoose.isObjectIdOrHexString(id)) throw httpError(400, 'Invalid cabin id');

  const cabin = await Cabin.findById(id);
  if (!cabin) throw httpError(404, 'Cabin not found');
  return cabin;
}

async function saveCabin(cabin) {
  try {
    await cabin.save();
  } catch (error) {
    // 11000 is MongoDB's code for a duplicate value (from the unique index)
    if (error.code === 11000) {
      throw httpError(409, `Cabin number "${cabin.cabinNumber}" already exists`);
    }
    throw error;
  }
}

// ---------- Routes ----------

// GET /api/cabins?search=a-1&type=AC&status=Available
export async function listCabins(req, res) {
  const { search = '', type = '', status = '' } = req.query;

  if (typeof search !== 'string') throw httpError(400, 'Search must be text');
  if (type !== '' && !TYPES.includes(type)) {
    throw httpError(400, `Type must be one of: ${TYPES.join(', ')}`);
  }
  if (status !== '' && !STATUSES.includes(status)) {
    throw httpError(400, `Status must be one of: ${STATUSES.join(', ')}`);
  }

  // A study hall has few cabins, so we load them all and filter here.
  // The counts need every cabin anyway, and the status is not in the database.
  const [cabins, occupants] = await Promise.all([Cabin.find(), getCabinOccupants()]);
  const all = cabins.map((cabin) => formatCabin(cabin, occupants));
  const countStatus = (name) => all.filter((cabin) => cabin.status === name).length;

  const searchText = search.trim().toUpperCase();
  const matching = all
    .filter((cabin) => cabin.cabinNumber.includes(searchText))
    .filter((cabin) => type === '' || cabin.type === type)
    .filter((cabin) => status === '' || cabin.status === status)
    // "numeric" puts A-2 before A-10
    .sort((a, b) => a.cabinNumber.localeCompare(b.cabinNumber, 'en', { numeric: true }));

  res.json({
    cabins: matching,
    // The counts cover all cabins, not only the matching ones
    counts: {
      total: all.length,
      available: countStatus('Available'),
      occupied: countStatus('Occupied'),
      inactive: countStatus('Inactive'),
    },
    monthlyFees: MONTHLY_FEES, // lets the form show the fee for each type
  });
}

// GET /api/cabins/:id
export async function getCabin(req, res) {
  const cabin = await findCabin(req.params.id);
  res.json(formatCabin(cabin, await getCabinOccupants()));
}

// POST /api/cabins
export async function createCabin(req, res) {
  const cabin = new Cabin(readCabinInput(req.body));
  await saveCabin(cabin);
  res.status(201).json(formatCabin(cabin, await getCabinOccupants()));
}

// PUT /api/cabins/:id
export async function updateCabin(req, res) {
  const cabin = await findCabin(req.params.id);
  const input = readCabinInput(req.body);
  const occupants = await getCabinOccupants();

  if (occupants.has(cabin.id)) {
    if (input.type !== cabin.type) {
      throw httpError(409, 'This cabin is occupied, so its type cannot be changed');
    }
    if (input.isActive === false) {
      throw httpError(409, 'This cabin is occupied, so it cannot be made inactive');
    }
  }

  cabin.set(input);
  await saveCabin(cabin);
  res.json(formatCabin(cabin, occupants));
}

// DELETE /api/cabins/:id
export async function deleteCabin(req, res) {
  const cabin = await findCabin(req.params.id);
  const occupants = await getCabinOccupants();

  if (occupants.has(cabin.id)) {
    throw httpError(409, 'This cabin is occupied, so it cannot be deleted');
  }

  await cabin.deleteOne();
  res.json({ message: 'Cabin deleted' });
}
