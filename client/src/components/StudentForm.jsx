// Pop-up form used for both adding and editing a student.
// student = null means "add"; otherwise it is the student to edit.
import { useEffect, useRef, useState } from 'react';
import { api, postJson, putJson } from '../api.js';
import { formatRupees, getToday, TYPE_LABELS } from '../format.js';

export default function StudentForm({ student, onSaved, onClose }) {
  const dialogRef = useRef(null);
  // One object holds all the fields. The names match what the server expects.
  const [fields, setFields] = useState({
    name: student?.name ?? '',
    studentNumber: student?.studentNumber ?? '',
    mobileNumber: student?.mobileNumber ?? '',
    joiningDate: student?.joiningDate ?? getToday(),
    // Empty for students from before fees existed: the admin must choose a date
    feesTrackedFrom: student ? (student.feesTrackedFrom ?? '') : getToday(),
    status: student?.status ?? 'Active',
    cabinId: student?.cabin?.id ?? '',
    whatsappConsent: student?.whatsappConsent ?? false,
  });
  const [cabins, setCabins] = useState(null); // available cabins, null while loading
  const [cabinsError, setCabinsError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadCabins() {
    setCabinsError('');
    try {
      const result = await api('/cabins?status=Available');
      setCabins(result.cabins);
    } catch (err) {
      setCabinsError(`Could not load the cabins. ${err.message}`);
    }
  }

  useEffect(() => {
    dialogRef.current.showModal();
    loadCabins();
  }, []);

  // The student's own cabin is occupied (by this student), so add it to the list
  const options = [...(cabins ?? [])];
  if (student?.cabin) options.unshift({ ...student.cabin, monthlyFee: student.monthlyFee });
  const selectedCabin = options.find((cabin) => cabin.id === fields.cabinId);
  const isActive = fields.status === 'Active';
  const isReactivating = isActive && student?.status === 'Inactive';

  function changeField(event) {
    const { name, value, type, checked } = event.target;
    setFields((current) => {
      const next = { ...current, [name]: type === 'checkbox' ? checked : value };
      // "Track fees from" follows the joining date until the admin changes it
      if (name === 'joiningDate' && current.feesTrackedFrom === current.joiningDate) {
        next.feesTrackedFrom = value;
      }
      return next;
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      // The fee is not sent: the server sets it from the cabin type
      const data = { ...fields, cabinId: isActive ? fields.cabinId : null };
      // Only send this date when its field is on the screen
      if (!isActive || isReactivating) delete data.feesTrackedFrom;
      if (student) await putJson(`/students/${student.id}`, data);
      else await postJson('/students', data);
      onSaved();
    } catch (err) {
      setError(err.message);
      setSaving(false);
      loadCabins(); // the chosen cabin may have been taken in the meantime
    }
  }

  return (
    // onClose also runs when the Esc key closes the pop-up
    <dialog ref={dialogRef} className="card" onClose={onClose} aria-labelledby="student-form-title">
      <form className="form" onSubmit={handleSubmit}>
        <h2 id="student-form-title">{student ? `Edit ${student.name}` : 'Add student'}</h2>

        <label htmlFor="name">Name</label>
        <input
          id="name"
          name="name"
          value={fields.name}
          onChange={changeField}
          maxLength={100}
          autoComplete="off"
          required
        />

        <label htmlFor="studentNumber">Student number</label>
        <input
          id="studentNumber"
          name="studentNumber"
          value={fields.studentNumber}
          onChange={changeField}
          placeholder="S-001"
          maxLength={20}
          autoComplete="off"
          required
        />

        <label htmlFor="mobileNumber">Mobile number (10 digits, or with +91)</label>
        <input
          id="mobileNumber"
          name="mobileNumber"
          type="tel"
          value={fields.mobileNumber}
          onChange={changeField}
          placeholder="9876543210"
          autoComplete="off"
          required
        />

        <label htmlFor="joiningDate">Joining date</label>
        <input
          id="joiningDate"
          name="joiningDate"
          type="date"
          value={fields.joiningDate}
          onChange={changeField}
          min="2000-01-01"
          max="2100-12-31"
          required
        />

        <label htmlFor="studentStatus">Status</label>
        <select id="studentStatus" name="status" value={fields.status} onChange={changeField}>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>

        {isActive ? (
          <>
            <label htmlFor="cabinId">Cabin</label>
            <select
              id="cabinId"
              name="cabinId"
              value={selectedCabin?.id ?? ''}
              onChange={changeField}
              required
            >
              <option value="">{cabins ? 'Choose a cabin' : 'Loading cabins...'}</option>
              {options.map((cabin) => (
                <option key={cabin.id} value={cabin.id}>
                  {cabin.cabinNumber}
                </option>
              ))}
            </select>
            {cabins && options.length === 0 && (
              <p className="status error">
                No cabin is available. Add one on the Cabins page, or make another student inactive.
              </p>
            )}
            {cabinsError && (
              <p className="status error" role="alert">
                {cabinsError}
              </p>
            )}

            <label htmlFor="cabinDetails">Type and monthly fee (set by cabin)</label>
            <input
              id="cabinDetails"
              value={
                selectedCabin
                  ? `${TYPE_LABELS[selectedCabin.type]}, ${formatRupees(selectedCabin.monthlyFee)}`
                  : ''
              }
              readOnly
            />

            {isReactivating ? (
              <p>Fees will be tracked from today, so the inactive months are not charged.</p>
            ) : (
              <>
                <label htmlFor="feesTrackedFrom">Track fees from</label>
                <input
                  id="feesTrackedFrom"
                  name="feesTrackedFrom"
                  type="date"
                  value={fields.feesTrackedFrom}
                  onChange={changeField}
                  min={fields.joiningDate}
                  max="2100-12-31"
                  aria-describedby="feesTrackedFromHelp"
                  required
                />
                <p id="feesTrackedFromHelp" className="help">
                  Fees due before this date are not created. If the student joined before you used
                  this system, choose the date from which you want to record fees here.
                </p>
              </>
            )}
          </>
        ) : (
          <p>An inactive student has no cabin. {student?.cabin && 'Saving will free the cabin.'}</p>
        )}

        <label className="checkbox">
          <input
            name="whatsappConsent"
            type="checkbox"
            checked={fields.whatsappConsent}
            onChange={changeField}
          />
          Student agreed to receive WhatsApp fee reminders
        </label>

        {error && (
          <p className="status error" role="alert">
            {error}
          </p>
        )}

        <div className="actions">
          <button disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
          <button type="button" className="secondary" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
