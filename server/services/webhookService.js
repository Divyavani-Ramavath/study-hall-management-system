// Handles what WhatsApp tells us: message statuses, and replies from students.
// WhatsApp may send the same update twice or in the wrong order, so every step
// here can safely run again.
import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import Student from '../models/Student.js';

// WhatsApp's word -> our new status, and the statuses it may replace.
// This stops a status from moving backwards, such as from Read to Sent.
const STATUS_CHANGES = {
  sent: { status: 'Sent', from: ['Sending', 'Unknown', 'Accepted'] },
  delivered: { status: 'Delivered', from: ['Sending', 'Unknown', 'Accepted', 'Sent'] },
  read: { status: 'Read', from: ['Sending', 'Unknown', 'Accepted', 'Sent', 'Delivered'] },
  failed: { status: 'Failed', from: ['Sending', 'Unknown', 'Accepted', 'Sent'] },
};

async function updateStatus({ id, status, errors, biz_opaque_callback_data: reference }) {
  const change = Object.hasOwn(STATUS_CHANGES, status) ? STATUS_CHANGES[status] : null;
  if (!change || typeof id !== 'string') return;

  // Find our record by WhatsApp's id, or by our own reference if we never got that id
  const matches = [{ messageId: id }];
  if (mongoose.isObjectIdOrHexString(reference)) matches.push({ _id: reference });

  const problem = errors?.[0];
  await Notification.updateOne(
    { $or: matches, mode: 'live', status: { $in: change.from } },
    {
      status: change.status,
      messageId: id,
      error: problem ? `${problem.title ?? ''} ${problem.error_data?.details ?? ''}`.trim() : '',
    }
  );
}

async function handleReply(message) {
  // A typed reply, or a tap on a reply button of the template
  const text = message.text?.body ?? message.button?.text ?? '';
  if (typeof text !== 'string' || !/^\s*stop[\s.!]*$/i.test(text)) return;

  // WhatsApp sends the number without "+". It can be missing for people who use a
  // WhatsApp username; then the message they replied to tells us the number.
  let mobileNumber = typeof message.from === 'string' ? `+${message.from}` : null;
  if (!mobileNumber && typeof message.context?.id === 'string') {
    mobileNumber = (await Notification.findOne({ messageId: message.context.id }))?.mobileNumber;
  }
  if (!mobileNumber) {
    console.warn('A STOP reply came without a phone number. Check WhatsApp Manager.');
    return;
  }

  // Siblings can share a number, so this can be more than one student
  const result = await Student.updateMany({ mobileNumber }, { whatsappConsent: false });
  console.log(`STOP reply: WhatsApp messages turned off for ${result.matchedCount} student(s)`);
}

export async function handleWebhook(body) {
  for (const entry of body?.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const status of change.value?.statuses ?? []) await updateStatus(status);
      for (const message of change.value?.messages ?? []) await handleReply(message);
    }
  }
}
