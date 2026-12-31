// Describes how a student is stored in MongoDB.
// The fee and the next due date are not stored: the server works them out.
// Fee records and payments are in FeeDue.js.
import mongoose from 'mongoose';

const studentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    studentNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true, // "s-1" is saved as "S-1", so both count as the same number
      unique: true,
    },
    // Always +91 and 10 digits. Not unique: siblings may share a parent's phone.
    mobileNumber: { type: String, required: true },
    // The id of a cabin. populate('cabin') replaces it with the full cabin.
    cabin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cabin',
      default: null,
      required() {
        return this.status === 'Active';
      },
    },
    joiningDate: { type: String, required: true }, // "2026-01-31", see dateService.js
    // No fees are created for due dates before this one.
    // null = not chosen yet, so no fees at all (students from before Phase 5).
    feesTrackedFrom: { type: String, default: null },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active' },
    whatsappConsent: { type: Boolean, default: false },
  },
  { timestamps: true } // adds createdAt and updatedAt
);

// One cabin can have only one Active student. MongoDB itself enforces this,
// even when two requests arrive at the same moment.
// "partial" means that Inactive students are left out of the rule.
studentSchema.index(
  { cabin: 1 },
  { unique: true, partialFilterExpression: { status: 'Active' } }
);

// Makes lists of Active or Inactive students fast
studentSchema.index({ status: 1, name: 1 });

export default mongoose.model('Student', studentSchema);
