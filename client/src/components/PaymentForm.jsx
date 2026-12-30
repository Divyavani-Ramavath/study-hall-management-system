// Pop-up form that records a payment for one fee.
import { useEffect, useRef, useState } from 'react';
import { postJson } from '../api.js';
import { formatDate, formatRupees, getToday } from '../format.js';

export default function PaymentForm({ fee, onSaved, onClose }) {
  const dialogRef = useRef(null);
  const [amount, setAmount] = useState(fee.remaining);
  const [date, setDate] = useState(getToday());
  const [method, setMethod] = useState('Cash');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // One id for as long as this form is open. If the same payment is sent twice
  // (a double click), the server sees the same id and records it only once.
  const [requestId] = useState(() => `${Date.now()}-${Math.random()}`);

  useEffect(() => {
    dialogRef.current.showModal();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const data = { amount: Number(amount), date, method, note, requestId };
      await postJson(`/fees/${fee.id}/payments`, data);
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="card" onClose={onClose} aria-labelledby="payment-form-title">
      <form className="form" onSubmit={handleSubmit}>
        <h2 id="payment-form-title">Record payment</h2>
        <p>
          {fee.student.name}, fee due {formatDate(fee.dueDate)}. Left to pay:{' '}
          <strong>{formatRupees(fee.remaining)}</strong>
        </p>

        <label htmlFor="amount">Amount in rupees</label>
        <input
          id="amount"
          type="number"
          inputMode="numeric"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          min={1}
          max={fee.remaining}
          step={1}
          required
        />

        <label htmlFor="paymentDate">Payment date</label>
        <input
          id="paymentDate"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          min="2000-01-01"
          max={getToday()}
          required
        />

        <label htmlFor="method">Method</label>
        <select id="method" value={method} onChange={(event) => setMethod(event.target.value)}>
          <option value="Cash">Cash</option>
          <option value="UPI">UPI</option>
          <option value="Bank Transfer">Bank Transfer</option>
          <option value="Other">Other</option>
        </select>

        <label htmlFor="note">Note (optional)</label>
        <input
          id="note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={200}
          autoComplete="off"
        />

        {error && (
          <p className="status error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button disabled={saving}>{saving ? 'Saving...' : 'Save payment'}</button>
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </form>
    </dialog>
  );
}
