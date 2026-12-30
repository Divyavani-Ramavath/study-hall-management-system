// Pop-up form used for both adding and editing a cabin.
// cabin = null means "add"; otherwise it is the cabin to edit.
import { useEffect, useRef, useState } from 'react';
import { postJson, putJson } from '../api.js';
import { formatRupees, TYPE_LABELS } from '../format.js';

export default function CabinForm({ cabin, monthlyFees, onSaved, onClose }) {
  const dialogRef = useRef(null);
  const [cabinNumber, setCabinNumber] = useState(cabin?.cabinNumber ?? '');
  const [type, setType] = useState(cabin?.type ?? '');
  const [floor, setFloor] = useState(cabin?.floor ?? '');
  const [isActive, setIsActive] = useState(cabin?.isActive ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // <dialog> is the browser's own pop-up. showModal() opens it over the page.
  useEffect(() => {
    dialogRef.current.showModal();
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      // The fee is not sent: the server sets it from the type
      const data = { cabinNumber, type, floor, isActive };
      if (cabin) await putJson(`/cabins/${cabin.id}`, data);
      else await postJson('/cabins', data);
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    // onClose also runs when the Esc key closes the pop-up
    <dialog ref={dialogRef} className="card" onClose={onClose} aria-labelledby="cabin-form-title">
      <form className="form" onSubmit={handleSubmit}>
        <h2 id="cabin-form-title">{cabin ? `Edit cabin ${cabin.cabinNumber}` : 'Add cabin'}</h2>

        <label htmlFor="cabinNumber">Cabin number</label>
        <input
          id="cabinNumber"
          value={cabinNumber}
          onChange={(event) => setCabinNumber(event.target.value)}
          placeholder="A-12"
          maxLength={20}
          required
        />

        <label htmlFor="type">Type</label>
        <select id="type" value={type} onChange={(event) => setType(event.target.value)} required>
          <option value="">Choose a type</option>
          {Object.keys(monthlyFees).map((key) => (
            <option key={key} value={key}>
              {TYPE_LABELS[key]}
            </option>
          ))}
        </select>

        <label htmlFor="monthlyFee">Monthly fee (set by type)</label>
        <input id="monthlyFee" value={type ? formatRupees(monthlyFees[type]) : ''} readOnly />

        <label htmlFor="floor">Floor (optional)</label>
        <input
          id="floor"
          value={floor}
          onChange={(event) => setFloor(event.target.value)}
          placeholder="Ground floor"
          maxLength={30}
        />

        <label className="checkbox">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
          />
          Active (can be given to a student)
        </label>

        {error && (
          <p className="status error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
          {/* type="button" stops this button from submitting the form */}
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
