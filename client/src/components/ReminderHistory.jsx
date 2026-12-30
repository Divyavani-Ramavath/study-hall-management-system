// The list of all reminders, with search, filters and pages.
// With a studentId it shows only the reminders of that student, without the filters.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import NotificationTable from './NotificationTable.jsx';

const NO_FILTERS = { search: '', status: '', from: '', to: '', page: 1 };

export default function ReminderHistory({ studentId = '' }) {
  const [data, setData] = useState(null); // { notifications, total, page, totalPages }
  const [filters, setFilters] = useState(NO_FILTERS);
  const [refreshCount, setRefreshCount] = useState(0); // +1 means "load the list again"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Works the same way as in Cabins.jsx
  useEffect(() => {
    let outdated = false;

    async function loadNotifications() {
      setLoading(true);
      setError('');
      try {
        const query = new URLSearchParams({ ...filters, studentId });
        const result = await api(`/notifications?${query}`);
        if (!outdated) setData(result);
      } catch (err) {
        if (!outdated) setError(err.message);
      } finally {
        if (!outdated) setLoading(false);
      }
    }

    const timer = setTimeout(loadNotifications, 250);

    return () => {
      outdated = true;
      clearTimeout(timer);
    };
  }, [filters, studentId, refreshCount]);

  function refresh() {
    setRefreshCount((count) => count + 1);
  }

  function changeFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value, page: 1 }));
  }

  function goToPage(page) {
    setFilters((current) => ({ ...current, page }));
  }

  const isFiltered = filters.search.trim() || filters.status || filters.from || filters.to;

  return (
    <>
      {!studentId && (
        <div className="filters">
          <input
            type="search"
            name="search"
            value={filters.search}
            onChange={changeFilter}
            placeholder="Search name or student number"
            aria-label="Search name or student number"
            maxLength={100}
          />
          <select name="status" value={filters.status} onChange={changeFilter} aria-label="Status">
            <option value="">All statuses</option>
            <option value="Simulated">Simulated</option>
            <option value="Sending">Sending</option>
            <option value="Accepted">Accepted</option>
            <option value="Sent">Sent</option>
            <option value="Delivered">Delivered</option>
            <option value="Read">Read</option>
            <option value="Failed">Failed</option>
            <option value="Unknown">Unknown</option>
          </select>
          <label className="date-filter">
            From
            <input type="date" name="from" value={filters.from} onChange={changeFilter} />
          </label>
          <label className="date-filter">
            To
            <input type="date" name="to" value={filters.to} onChange={changeFilter} />
          </label>
          {isFiltered && (
            <button className="secondary" onClick={() => setFilters(NO_FILTERS)}>
              Clear
            </button>
          )}
        </div>
      )}

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={refresh}>Try again</button>
        </>
      )}

      {loading && !data && <p>Loading reminders...</p>}

      {!error && data && data.total === 0 && (
        <p className="empty">
          {isFiltered ? 'No reminders match your search or filters.' : 'No reminders yet.'}
        </p>
      )}

      {!error && data && data.total > 0 && (
        <>
          <NotificationTable notifications={data.notifications} />

          <div className="pagination">
            <button
              className="secondary"
              onClick={() => goToPage(data.page - 1)}
              disabled={loading || data.page <= 1}
            >
              Previous
            </button>
            <span>
              Page {data.page} of {data.totalPages} ({data.total}{' '}
              {data.total === 1 ? 'reminder' : 'reminders'})
            </span>
            <button
              className="secondary"
              onClick={() => goToPage(data.page + 1)}
              disabled={loading || data.page >= data.totalPages}
            >
              Next
            </button>
          </div>
        </>
      )}
    </>
  );
}
