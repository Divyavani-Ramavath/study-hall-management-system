// Pop-up form that cancels a wrong payment. The reason is kept in the history.
import { useEffect, useRef, useState } from 'react';
import { postJson } from '../api.js';
import { formatDate, formatRupees } from '../format.js';

export default function CancelPaymentForm({ feeId, payment, onSaved, onClose }) {
  const dialogRef = useRef(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    dialogRef.current.showModal();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      await postJson(`/fees/${feeId}/payments/${payment.id}/cancel`, { reason });
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <dialog ref={dialogRef} className="card" onClose={onClose} aria-labelledby="cancel-form-title">
      <form className="form" onSubmit={handleSubmit}>
        <h2 id="cancel-form-title">Cancel payment</h2>
        <p>
          {formatRupees(payment.amount)} paid on {formatDate(payment.date)}. The payment stays in the
          history, marked as cancelled. This cannot be undone.
        </p>

        <label htmlFor="reason">Reason</label>
        <input
          id="reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Wrong amount"
          maxLength={200}
          autoComplete="off"
          required
        />

        {error && (
          <p className="status error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button className="danger" disabled={saving}>
            {saving ? 'Cancelling...' : 'Cancel payment'}
          </button>
          <button type="button" className="secondary" onClick={onClose}>
            Keep payment
          </button>
        </div>
      </form>
    </dialog>
  );
}
