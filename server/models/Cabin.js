// Describes how a cabin is stored in MongoDB.
// The fee and the status are not stored: the server works them out (see cabinController.js).
import mongoose from 'mongoose';
import { MONTHLY_FEES } from '../config/fees.js';

const cabinSchema = new mongoose.Schema(
  {
    cabinNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true, // "a-12" is saved as "A-12", so both count as the same cabin
      unique: true, // creates the unique index: MongoDB refuses a duplicate
    },
    type: { type: String, required: true, enum: Object.keys(MONTHLY_FEES) },
    floor: { type: String, trim: true, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

export default mongoose.model('Cabin', cabinSchema);
