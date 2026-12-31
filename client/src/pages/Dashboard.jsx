// The first page after login: figures, chart, short lists and quick actions.
// The server works out every figure. This page only shows them.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import BarChart from '../components/BarChart.jsx';
import Count from '../components/Count.jsx';
import ReportTable from '../components/ReportTable.jsx';
import SystemStatus from '../components/SystemStatus.jsx';
import { formatDate, formatMonth, formatRupees } from '../format.js';

const FEE_COLUMNS = [
  { key: 'student', label: 'Student' },
  { key: 'mobile', label: 'Mobile' },
  { key: 'cabin', label: 'Cabin' },
  { key: 'dueDate', label: 'Due date', type: 'date' },
  { key: 'remaining', label: 'Remaining', type: 'rupees' },
];
const DUE_TODAY_COLUMNS = [...FEE_COLUMNS, { key: 'status', label: 'Status', type: 'status' }];
const OVERDUE_COLUMNS = [
  ...FEE_COLUMNS,
  { key: 'daysOverdue', label: 'Days overdue', type: 'number' },
  { key: 'studentStatus', label: 'Student is', type: 'status' },
];
const REMINDER_COLUMNS = [
  { key: 'createdAt', label: 'Created', type: 'moment' },
  { key: 'student', label: 'Student' },
  { key: 'mobile', label: 'Mobile' },
  { key: 'status', label: 'Status', type: 'status' },
  { key: 'details', label: 'Problem' },
];

export default function Dashboard() {
  const [data, setData] = useState(null); // all figures from the server
  const [error, setError] = useState('');

  async function loadDashboard() {
    setError('');
    try {
      setData(await api('/dashboard'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadDashboard();
  }, []);

  return (
    <>
      <div className="page-header">
        <h1>Dashboard</h1>
        <SystemStatus />
      </div>

      <nav className="quick-actions" aria-label="Quick actions">
        <Link className="button-link" to="/students?add=1">
          Add New Student
        </Link>
        <Link className="button-link" to="/fees?pay=1">
          Record Fee Payment
        </Link>
        <Link className="button-link" to="/reminders">
          WhatsApp Reminders
        </Link>
        <Link className="button-link" to="/reports">
          View Reports
        </Link>
      </nav>

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={loadDashboard}>Try again</button>
        </>
      )}

      {!error && !data && <p>Loading dashboard...</p>}
      {!error && data && <Figures data={data} />}
    </>
  );
}

function Figures({ data }) {
  const { students, overdue, cabins, dueToday, longestOverdue, reminderProblems } = data;

  return (
    <>
      <div className="counts">
        <Count label="Total Active Students" value={students.total} to="/students?status=Active" />
        <Count label="Paid" value={students.paid} to="/students?group=Paid" />
        <Count
          label="Pending (due in 7 days)"
          value={students.pending}
          to="/students?group=Pending"
        />
        <Count label="Overdue" value={students.overdue} to="/students?group=Overdue" />
      </div>

      {students.withoutFees > 0 && (
        <p className="status info">
          {students.withoutFees} active {students.withoutFees === 1 ? 'student has' : 'students have'}{' '}
          no &quot;Track fees from&quot; date, so no fees are created for them. They are counted as
          Paid.
        </p>
      )}

      <div className="counts three">
        <Count
          label={`Collected in ${formatMonth(data.today.slice(0, 7))} (by payment date)`}
          value={formatRupees(data.collectedThisMonth)}
          to="/reports/collection"
        />
        <Count
          label="Due today or in the next 7 days"
          value={formatRupees(data.dueSoon)}
          to="/reports/pending"
        />
        <Count
          label={`Cabins occupied, ${cabins.available} available`}
          value={cabins.occupied}
          to="/reports/cabins"
        />
        <Count label="Total overdue" value={formatRupees(overdue.total)} to="/reports/overdue" />
        <Count
          label="Overdue from Active students"
          value={formatRupees(overdue.active)}
          to="/reports/overdue?studentStatus=Active"
        />
        <Count
          label="Overdue from Inactive students"
          value={formatRupees(overdue.inactive)}
          to="/reports/overdue?studentStatus=Inactive"
        />
      </div>

      <section className="card full">
        <h2>Money collected in the last 6 months (by payment date)</h2>
        <BarChart months={data.collectedByMonth} />
      </section>

      <div className="dashboard-lists">
        <ShortList
          title={`Due today, ${formatDate(data.today)}`}
          list={dueToday}
          columns={DUE_TODAY_COLUMNS}
          empty="No unpaid fees are due today."
          to="/reports/pending"
        />
        <ShortList
          title="Longest overdue"
          list={longestOverdue}
          columns={OVERDUE_COLUMNS}
          empty="No overdue fees."
          to="/reports/overdue"
        />
        <ShortList
          title="Reminders that failed or have an unknown result"
          list={reminderProblems}
          columns={REMINDER_COLUMNS}
          empty="No reminder problems."
          to="/reports/notifications?kind=live"
        />
      </div>
    </>
  );
}

// The first few rows, with a link to the full report
function ShortList({ title, list, columns, empty, to }) {
  return (
    <section className="card full">
      <h2>
        {title} ({list.total})
      </h2>
      {list.total === 0 ? (
        <p>{empty}</p>
      ) : (
        <>
          <ReportTable columns={columns} rows={list.rows} />
          <p>
            {list.total > list.rows.length && `Showing ${list.rows.length} of ${list.total}. `}
            <Link to={to}>Open the full report</Link>
          </p>
        </>
      )}
    </section>
  );
}
