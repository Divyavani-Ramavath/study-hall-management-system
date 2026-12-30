// Cabin management: counts, search, filters, list, add, edit and delete.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import CabinForm from '../components/CabinForm.jsx';
import { formatRupees, TYPE_LABELS } from '../format.js';

export default function Cabins() {
  const [data, setData] = useState(null); // { cabins, counts, monthlyFees } from the server
  const [filters, setFilters] = useState({ search: '', type: '', status: '' });
  const [refreshCount, setRefreshCount] = useState(0); // +1 means "load the list again"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(''); // loading the list failed
  const [deleteError, setDeleteError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  // null = form closed, { cabin: null } = add, { cabin } = edit
  const [form, setForm] = useState(null);

  // Loads the list when the page opens, a filter changes, or refresh() is called
  useEffect(() => {
    let outdated = false;

    async function loadCabins() {
      setLoading(true);
      setError('');
      try {
        const result = await api(`/cabins?${new URLSearchParams(filters)}`);
        if (!outdated) setData(result);
      } catch (err) {
        if (!outdated) setError(err.message);
      } finally {
        if (!outdated) setLoading(false);
      }
    }

    // Wait a moment, so that typing "A-12" sends one request instead of four
    const timer = setTimeout(loadCabins, 250);

    // Runs before the next load: cancels the old one, or ignores its late answer
    return () => {
      outdated = true;
      clearTimeout(timer);
    };
  }, [filters, refreshCount]);

  function refresh() {
    setRefreshCount((count) => count + 1);
  }

  function changeFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function handleSaved() {
    setForm(null);
    refresh();
  }

  async function handleDelete(cabin) {
    if (!window.confirm(`Delete cabin ${cabin.cabinNumber}? This cannot be undone.`)) return;

    setDeleteError('');
    setDeletingId(cabin.id);
    try {
      await api(`/cabins/${cabin.id}`, { method: 'DELETE' });
    } catch (err) {
      setDeleteError(`Could not delete cabin ${cabin.cabinNumber}. ${err.message}`);
    } finally {
      setDeletingId(null);
      refresh();
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Cabins</h1>
        {/* The form needs the fees, so wait until they are loaded */}
        <button onClick={() => setForm({ cabin: null })} disabled={!data}>
          Add cabin
        </button>
      </div>

      {data && (
        <div className="counts">
          <Count label="Total" value={data.counts.total} />
          <Count label="Available" value={data.counts.available} />
          <Count label="Occupied" value={data.counts.occupied} />
          <Count label="Inactive" value={data.counts.inactive} />
        </div>
      )}

      <div className="filters">
        <input
          type="search"
          name="search"
          value={filters.search}
          onChange={changeFilter}
          placeholder="Search cabin number"
          aria-label="Search cabin number"
        />
        <select name="type" value={filters.type} onChange={changeFilter} aria-label="Type">
          <option value="">All types</option>
          <option value="AC">AC</option>
          <option value="NON_AC">Non-AC</option>
        </select>
        <select name="status" value={filters.status} onChange={changeFilter} aria-label="Status">
          <option value="">All statuses</option>
          <option value="Available">Available</option>
          <option value="Occupied">Occupied</option>
          <option value="Inactive">Inactive</option>
        </select>
      </div>

      {deleteError && (
        <p className="status error" role="alert">
          {deleteError}
        </p>
      )}

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={refresh}>Try again</button>
        </>
      )}

      {loading && !data && <p>Loading cabins...</p>}

      {!error && data && data.cabins.length === 0 && (
        <p className="empty">
          {data.counts.total === 0
            ? 'No cabins yet. Click "Add cabin" to create the first one.'
            : 'No cabins match your search or filters.'}
        </p>
      )}

      {!error && data && data.cabins.length > 0 && (
        // On a phone, CSS shows each row as a card and uses data-label as the heading
        <table className="table">
          <thead>
            <tr>
              <th>Cabin</th>
              <th>Floor</th>
              <th>Type</th>
              <th>Monthly fee</th>
              <th>Status</th>
              <th>Student</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.cabins.map((cabin) => (
              <tr key={cabin.id}>
                <td data-label="Cabin">
                  <strong>{cabin.cabinNumber}</strong>
                </td>
                <td data-label="Floor">{cabin.floor || '-'}</td>
                <td data-label="Type">{TYPE_LABELS[cabin.type]}</td>
                <td data-label="Monthly fee">{formatRupees(cabin.monthlyFee)}</td>
                <td data-label="Status">
                  <span className={`badge ${cabin.status.toLowerCase()}`}>{cabin.status}</span>
                </td>
                <td data-label="Student">
                  {cabin.student ? (
                    <Link to={`/students/${cabin.student.id}`}>{cabin.student.name}</Link>
                  ) : (
                    '-'
                  )}
                </td>
                <td data-label="Actions">
                  <div className="actions">
                    <button
                      className="secondary"
                      onClick={() => setForm({ cabin })}
                      aria-label={`Edit cabin ${cabin.cabinNumber}`}
                    >
                      Edit
                    </button>
                    <button
                      className="danger"
                      onClick={() => handleDelete(cabin)}
                      disabled={deletingId === cabin.id}
                      aria-label={`Delete cabin ${cabin.cabinNumber}`}
                    >
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {form && (
        <CabinForm
          cabin={form.cabin}
          monthlyFees={data.monthlyFees}
          onSaved={handleSaved}
          onClose={() => setForm(null)}
        />
      )}
    </>
  );
}

function Count({ label, value }) {
  return (
    <div className="count">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}
