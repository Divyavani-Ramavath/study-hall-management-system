// All fees: totals, search, filters, list with pages, and recording a payment.
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import Count from '../components/Count.jsx';
import PaymentForm from '../components/PaymentForm.jsx';
import SendReminderButton from '../components/SendReminderButton.jsx';
import { badgeClass, formatDate, formatRupees } from '../format.js';

const NO_FILTERS = { search: '', status: '', dueMonth: '', dueSoon: '', page: 1 };

export default function Fees() {
  const [data, setData] = useState(null); // { fees, total, page, totalPages } from the server
  const [summary, setSummary] = useState(null); // the three totals
  const [filters, setFilters] = useState(NO_FILTERS);
  const [refreshCount, setRefreshCount] = useState(0); // +1 means "load everything again"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [payingFee, setPayingFee] = useState(null); // the fee in the payment form
  // The dashboard opens /fees?pay=1 to record a payment: then the search box is ready to type in
  const [address] = useSearchParams();
  const wantsToPay = address.has('pay');

  // Loads the list when the page opens, a filter changes, or refresh() is called.
  // It works the same way as in Cabins.jsx.
  useEffect(() => {
    let outdated = false;

    async function loadFees() {
      setLoading(true);
      setError('');
      try {
        // Both requests at the same time
        const [list, totals] = await Promise.all([
          api(`/fees?${new URLSearchParams(filters)}`),
          api('/fees/summary'),
        ]);
        if (outdated) return;
        setData(list);
        setSummary(totals);
      } catch (err) {
        if (!outdated) setError(err.message);
      } finally {
        if (!outdated) setLoading(false);
      }
    }

    const timer = setTimeout(loadFees, 250);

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
    // A new search starts at page 1 again
    setFilters((current) => ({ ...current, [name]: value, page: 1 }));
  }

  function goToPage(page) {
    setFilters((current) => ({ ...current, page }));
  }

  function handleSaved() {
    setPayingFee(null);
    refresh();
  }

  const isFiltered =
    filters.search.trim() || filters.status || filters.dueMonth || filters.dueSoon;

  return (
    <>
      <h1>Fees</h1>

      {summary && (
        <div className="counts three">
          <Count label="Pending (not overdue yet)" value={formatRupees(summary.totalPending)} />
          <Count label="Overdue" value={formatRupees(summary.totalOverdue)} />
          <Count label="Collected this month" value={formatRupees(summary.collectedThisMonth)} />
        </div>
      )}

      {wantsToPay && (
        <p className="status info">
          Search for the student, then press &quot;Record payment&quot; next to the fee.
        </p>
      )}

      <div className="filters">
        <input
          type="search"
          name="search"
          value={filters.search}
          onChange={changeFilter}
          placeholder="Search name, student number or cabin"
          aria-label="Search name, student number or cabin"
          maxLength={100}
          autoFocus={wantsToPay}
        />
        <select name="status" value={filters.status} onChange={changeFilter} aria-label="Status">
          <option value="">All statuses</option>
          <option value="Overdue">Overdue</option>
          <option value="Pending">Pending</option>
          <option value="Partially Paid">Partially Paid</option>
          <option value="Paid">Paid</option>
        </select>
        <select name="dueSoon" value={filters.dueSoon} onChange={changeFilter} aria-label="Due soon">
          <option value="">Any due date</option>
          <option value="true">Due in the next 7 days</option>
        </select>
        <label className="month">
          Due month
          <input
            type="month"
            name="dueMonth"
            value={filters.dueMonth}
            onChange={changeFilter}
            placeholder="2026-01"
          />
        </label>
        {isFiltered && (
          <button className="secondary" onClick={() => setFilters(NO_FILTERS)}>
            Clear
          </button>
        )}
      </div>

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={refresh}>Try again</button>
        </>
      )}

      {loading && !data && <p>Loading fees...</p>}

      {!error && data && data.total === 0 && (
        <p className="empty">
          {isFiltered
            ? 'No fees match your search or filters.'
            : 'No fees yet. They are created automatically when you add a student.'}
        </p>
      )}

      {!error && data && data.total > 0 && (
        <>
          <div className="table-scroll">
            <table className="table wide">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Cabin</th>
                  <th>Due date</th>
                  <th>Amount</th>
                  <th>Paid</th>
                  <th>Remaining</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.fees.map((fee) => (
                  <tr key={fee.id}>
                    <td data-label="Student" className="long-text">
                      <Link to={`/students/${fee.student.id}`}>{fee.student.name}</Link>
                    </td>
                    <td data-label="Cabin">{fee.cabinNumber}</td>
                    <td data-label="Due date">{formatDate(fee.dueDate)}</td>
                    <td data-label="Amount">{formatRupees(fee.amount)}</td>
                    <td data-label="Paid">{formatRupees(fee.paid)}</td>
                    <td data-label="Remaining">{formatRupees(fee.remaining)}</td>
                    <td data-label="Status">
                      <span className={badgeClass(fee.status)}>{fee.status}</span>
                    </td>
                    <td data-label="Actions">
                      {fee.remaining > 0 ? (
                        <div className="actions">
                          <button
                            onClick={() => setPayingFee(fee)}
                            aria-label={`Record payment for ${fee.student.name}, due ${formatDate(fee.dueDate)}`}
                          >
                            Record payment
                          </button>
                          <SendReminderButton fee={fee} />
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <button
              className="secondary"
              onClick={() => goToPage(data.page - 1)}
              disabled={loading || data.page <= 1}
            >
              Previous
            </button>
            <span>
              Page {data.page} of {data.totalPages} ({data.total} {data.total === 1 ? 'fee' : 'fees'})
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

      {payingFee && (
        <PaymentForm fee={payingFee} onSaved={handleSaved} onClose={() => setPayingFee(null)} />
      )}
    </>
  );
}
