// Button that sends one WhatsApp reminder for a fee, and shows the result under it.
import { useState } from 'react';
import { postJson } from '../api.js';
import { formatDate } from '../format.js';

// What to tell the admin for each result
const RESULTS = {
  Simulated: 'Test mode: saved, not sent',
  Accepted: 'Sent to WhatsApp',
  Unknown: 'No clear answer. Check the reminder history before you try again.',
};

export default function SendReminderButton({ fee, onSent }) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState('');

  async function handleClick() {
    const question = `Send a WhatsApp reminder to ${fee.student.name} for the fee due ${formatDate(fee.dueDate)}?`;
    if (!window.confirm(question)) return;

    setResult('');
    setSending(true);
    try {
      const notification = await postJson(`/fees/${fee.id}/remind`);
      setResult(RESULTS[notification.status] ?? `${notification.status}. ${notification.error}`);
      onSent?.();
    } catch (err) {
      setResult(err.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="reminder-button">
      <button
        className="secondary"
        onClick={handleClick}
        disabled={sending || Boolean(fee.reminderBlockedReason)}
        aria-label={`Send reminder to ${fee.student.name}, due ${formatDate(fee.dueDate)}`}
      >
        {sending ? 'Sending...' : 'Send reminder'}
      </button>
      {/* The reason is normal text, because a phone has no mouse to hover with */}
      {fee.reminderBlockedReason && <small>{fee.reminderBlockedReason}</small>}
      {result && <small role="status">{result}</small>}
    </div>
  );
}
