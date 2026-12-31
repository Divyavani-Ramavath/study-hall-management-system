// Student management: search, filters, list with pages, add, edit and delete.
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import StudentForm from '../components/StudentForm.jsx';
import { formatDate, formatRupees, TYPE_LABELS } from '../format.js';

// The dashboard links here with filters in the address, such as /students?group=Overdue.
// A new key makes React start again with the new filters when the address changes.
export default function Students() {
  const { search } = useLocation();
  return <StudentList key={search} address={new URLSearchParams(search)} />;
}

function StudentList({ address }) {
  const navigate = useNavigate();
  const [data, setData] = useState(null); // { students, total, page, totalPages } from the server
  const [filters, setFilters] = useState({
    search: '',
    status: address.get('status') ?? '',
    type: address.get('type') ?? '',
    group: address.get('group') ?? '',
    page: 1,
  });
  const [refreshCount, setRefreshCount] = useState(0); // +1 means "load the list again"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(''); // loading the list failed
  const [deleteError, setDeleteError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  // null = form closed, { student: null } = add, { student } = edit
  const [form, setForm] = useState(address.has('add') ? { student: null } : null);

  // Loads the list when the page opens, a filter changes, or refresh() is called.
  // It works the same way as in Cabins.jsx.
  useEffect(() => {
    let outdated = false;

    async function loadStudents() {
      setLoading(true);
      setError('');
      try {
        const result = await api(`/students?${new URLSearchParams(filters)}`);
        if (!outdated) setData(result);
      } catch (err) {
        if (!outdated) setError(err.message);
      } finally {
        if (!outdated) setLoading(false);
      }
    }

    // Wait a moment, so that fast typing sends one request
    const timer = setTimeout(loadStudents, 250);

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

  function closeForm() {
    setForm(null);
    // Remove "?add=1", so that the form does not open again when the page is refreshed
    if (address.has('add')) navigate('/students', { replace: true });
  }

  function handleSaved() {
    closeForm();
    refresh();
  }

  async function handleDelete(student) {
    const message =
      `Delete ${student.name} (${student.studentNumber}) permanently?\n\n` +
      'To keep their record, press Cancel, then use Edit to mark them Inactive instead.';
    if (!window.confirm(message)) return;

    setDeleteError('');
    setDeletingId(student.id);
    try {
      await api(`/students/${student.id}`, { method: 'DELETE' });
    } catch (err) {
      setDeleteError(`Could not delete ${student.name}. ${err.message}`);
    } finally {
      setDeletingId(null);
      refresh();
    }
  }

  const isFiltered = filters.search.trim() || filters.status || filters.type || filters.group;

  return (
    <>
      <div className="page-header">
        <h1>Students</h1>
        <button onClick={() => setForm({ student: null })}>Add student</button>
      </div>

      <div className="filters">
        <input
          type="search"
          name="search"
          value={filters.search}
          onChange={changeFilter}
          placeholder="Search name, student number or cabin"
          aria-label="Search name, student number or cabin"
          maxLength={100}
        />
        <select name="status" value={filters.status} onChange={changeFilter} aria-label="Status">
          <option value="">All statuses</option>
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
        <select name="type" value={filters.type} onChange={changeFilter} aria-label="Cabin type">
          <option value="">All cabin types</option>
          <option value="AC">AC</option>
          <option value="NON_AC">Non-AC</option>
        </select>
        <select name="group" value={filters.group} onChange={changeFilter} aria-label="Fees">
          <option value="">All fees</option>
          <option value="Overdue">Fees overdue</option>
          <option value="Pending">Fees pending (next 7 days)</option>
          <option value="Paid">Fees paid</option>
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

      {loading && !data && <p>Loading students...</p>}

      {!error && data && data.total === 0 && (
        <p className="empty">
          {isFiltered
            ? 'No students match your search or filters.'
            : 'No students yet. Click "Add student" to create the first one.'}
        </p>
      )}

      {!error && data && data.total > 0 && (
        <>
          {/* table-scroll lets this wide table scroll sideways on medium screens */}
          <div className="table-scroll">
            <table className="table wide">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Student no.</th>
                  <th>Mobile</th>
                  <th>Cabin</th>
                  <th>Type</th>
                  <th>Monthly fee</th>
                  <th>Joined</th>
                  <th>Next due</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.students.map((student) => (
                  <tr key={student.id}>
                    <td data-label="Name" className="name">
                      <Link to={`/students/${student.id}`}>{student.name}</Link>
                    </td>
                    <td data-label="Student no.">{student.studentNumber}</td>
                    <td data-label="Mobile">{student.mobileNumber}</td>
                    <td data-label="Cabin">{student.cabin?.cabinNumber ?? '-'}</td>
                    <td data-label="Type">{student.cabin ? TYPE_LABELS[student.cabin.type] : '-'}</td>
                    <td data-label="Monthly fee">
                      {student.cabin ? formatRupees(student.monthlyFee) : '-'}
                    </td>
                    <td data-label="Joined">{formatDate(student.joiningDate)}</td>
                    <td data-label="Next due">
                      {student.nextDueDate ? formatDate(student.nextDueDate) : '-'}
                    </td>
                    <td data-label="Status">
                      <span className={`badge ${student.status.toLowerCase()}`}>
                        {student.status}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <div className="actions">
                        <button
                          className="secondary"
                          onClick={() => setForm({ student })}
                          aria-label={`Edit ${student.name}`}
                        >
                          Edit
                        </button>
                        <button
                          className="danger"
                          onClick={() => handleDelete(student)}
                          disabled={deletingId === student.id}
                          aria-label={`Delete ${student.name}`}
                        >
                          Delete
                        </button>
                      </div>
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
              Page {data.page} of {data.totalPages} ({data.total}{' '}
              {data.total === 1 ? 'student' : 'students'})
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

      {form && (
        <StudentForm student={form.student} onSaved={handleSaved} onClose={closeForm} />
      )}
    </>
  );
}
