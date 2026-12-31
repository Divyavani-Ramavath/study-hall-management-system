// One record for each WhatsApp reminder. It is saved BEFORE the message is sent.
import mongoose from 'mongoose';

export const NOTIFICATION_STATUSES = [
  'Sending', // saved, waiting for WhatsApp's answer
  'Simulated', // test mode: nothing was sent
  'Accepted', // WhatsApp took the message
  'Sent',
  'Delivered',
  'Read',
  'Failed', // WhatsApp refused it, or could not deliver it
  'Unknown', // no clear answer: it may or may not have been sent
];

const notificationSchema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
    feeDue: { type: mongoose.Schema.Types.ObjectId, ref: 'FeeDue', required: true },
    mobileNumber: { type: String, required: true },
    // Copied, so the history stays correct when the student or the fee changes
    studentName: { type: String, required: true },
    cabinNumber: { type: String, required: true },
    remainingAmount: { type: Number, required: true },
    dueDate: { type: String, required: true },
    text: { type: String, required: true },
    type: { type: String, enum: ['Automatic', 'Manual'], required: true },
    reminderDay: { type: Number, default: null }, // 0, 3 or 7; null for a manual reminder
    scheduledDate: { type: String, required: true }, // the day it was meant for
    mode: { type: String, enum: ['test', 'live'], required: true },
    status: { type: String, enum: NOTIFICATION_STATUSES, required: true },
    messageId: { type: String, default: null }, // WhatsApp's id for the message
    error: { type: String, default: '' },
  },
  { timestamps: true }
);

// MongoDB refuses a second automatic reminder for the same fee and reminder day.
// "mode" is part of the rule, so a simulated reminder never blocks a real one.
notificationSchema.index(
  { feeDue: 1, reminderDay: 1, mode: 1 },
  { unique: true, partialFilterExpression: { type: 'Automatic' } }
);

// At most one manual reminder for each fee and day
notificationSchema.index(
  { feeDue: 1, scheduledDate: 1, mode: 1 },
  { unique: true, partialFilterExpression: { type: 'Manual' } }
);

notificationSchema.index({ messageId: 1 }); // makes webhook updates fast

// Make the reminder history and the report fast
notificationSchema.index({ createdAt: -1 });
notificationSchema.index({ student: 1, createdAt: -1 });
notificationSchema.index({ status: 1, createdAt: -1 });

export default mongoose.model('Notification', notificationSchema);
