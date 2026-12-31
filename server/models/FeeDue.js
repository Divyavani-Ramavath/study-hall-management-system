// One record for each student and due date, with the payments made for it.
// The paid amount and the status are not stored: see feeStatus.js.
import mongoose from 'mongoose';
import { MONTHLY_FEES } from '../config/fees.js';

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

// Whole rupees only
const wholeNumber = { validator: Number.isInteger, message: 'Amount must be in whole rupees' };

// Payments are stored inside the fee they belong to. They are never deleted, only cancelled.
const paymentSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 1, validate: wholeNumber },
    date: { type: String, required: true }, // "2026-01-31"
    method: { type: String, required: true, enum: PAYMENT_METHODS },
    note: { type: String, default: '' },
    // Made by the payment form. The same id twice means a double click.
    requestId: { type: String, required: true },
    cancelled: { type: Boolean, default: false },
    cancelReason: { type: String, default: '' },
    cancelledOn: { type: String, default: null },
  },
  { timestamps: true }
);

const feeDueSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    dueDate: { type: String, required: true }, // "2026-01-31"
    amount: { type: Number, required: true, min: 0, validate: wholeNumber },
    // Copied from the cabin, so old fees stay correct when the student moves
    cabinNumber: { type: String, required: true },
    cabinType: { type: String, required: true, enum: Object.keys(MONTHLY_FEES) },
    payments: [paymentSchema],
  },
  { timestamps: true }
);

// MongoDB refuses a second fee for the same student and due date
feeDueSchema.index({ student: 1, dueDate: 1 }, { unique: true });

// Make the lists, the dashboard and the reports fast
feeDueSchema.index({ dueDate: 1 });
feeDueSchema.index({ 'payments.date': 1 });

export default mongoose.model('FeeDue', feeDueSchema);
