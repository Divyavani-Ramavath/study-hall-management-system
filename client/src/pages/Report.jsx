// Shows one report: filters, totals, table with pages, Print and Download CSV.
// All seven reports use this page. The name comes from the address: /reports/overdue
import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { api, downloadFile } from '../api.js';
import Count from '../components/Count.jsx';
import ReportFilters from '../components/ReportFilters.jsx';
import ReportTable from '../components/ReportTable.jsx';
import { formatDate, formatMonth, formatRupees } from '../format.js';
import { getFirstFilters, REPORTS } from '../reports.js';
import NotFound from './NotFound.jsx';

const ROWS_PER_PAGE = 25;

export default function Report() {
  const { name } = useParams();
  const { search } = useLocation();
  if (!Object.hasOwn(REPORTS, name)) return <NotFound />;

  // A new key makes React start again when another report or other filters are opened
  return <ReportPage key={name + search} name={name} address={new URLSearchParams(search)} />;
}

function ReportPage({ name, address }) {
  const report = REPORTS[name];
  const [filters, setFilters] = useState(() => getFirstFilters(report, address));
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null); // the answer of the server
  const [printData, setPrintData] = useState(null); // the same with ALL rows, only while printing
  const [refreshCount, setRefreshCount] = useState(0); // +1 means "load the report again"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false); // preparing the print or the CSV file
  const [actionError, setActionError] = useState('');

  // Only the payment history needs a choice before it can show anything
  const needsStudent = 'studentId' in filters && !filters.studentId;

  // Loads the report when a filter or the page changes. It works the same way as in Cabins.jsx.
  useEffect(() => {
    if (needsStudent) return undefined;
    let outdated = false;

    async function loadReport() {
      setLoading(true);
      setError('');
      try {
        const query = new URLSearchParams({ ...filters, page, limit: ROWS_PER_PAGE });
        const result = await api(`/reports/${name}?${query}`);
        if (!outdated) setData(result);
      } catch (err) {
        if (!outdated) setError(err.message);
      } finally {
        if (!outdated) setLoading(false);
      }
    }

    // Wait a moment, so that fast typing sends one request
    const timer = setTimeout(loadReport, 250);

    return () => {
      outdated = true;
      clearTimeout(timer);
    };
  }, [name, filters, page, needsStudent, refreshCount]);

  // When all rows are on the page, open the print window. Afterwards, show one page again.
  useEffect(() => {
    if (!printData) return undefined;
    const finish = () => setPrintData(null);
    window.addEventListener('afterprint', finish);
    window.print();
    return () => window.removeEventListener('afterprint', finish);
  }, [printData]);

  function changeFilter(filterName, value) {
    setFilters((current) => ({ ...current, [filterName]: value }));
    setPage(1); // a new search starts at page 1 again
    setLoading(true); // Print and Download wait until the new figures are here
    setActionError('');
  }

  // Runs the print or the download, and shows the error if it does not work
  async function runAction(action) {
    setActionError('');
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const query = new URLSearchParams(filters);
  const handlePrint = () =>
    runAction(async () => setPrintData(await api(`/reports/${name}?${query}&all=true`)));
  const handleDownload = () => runAction(() => downloadFile(`/reports/${name}/csv?${query}`));

  const shown = printData ?? data;
  const canExport = !needsStudent && !loading && !error && data?.total > 0 && !busy;

  return (
    <>
      <p className="no-print">
        <Link to="/reports">Back to reports</Link>
      </p>

      <div className="page-header">
        <h1>{report.title}</h1>
        <div className="actions no-print">
          <button className="secondary" onClick={handlePrint} disabled={!canExport}>
            Print
          </button>
          <button onClick={handleDownload} disabled={!canExport}>
            Download CSV
          </button>
        </div>
      </div>

      <ReportFilters filters={report.filters} values={filters} onChange={changeFilter} />
      {report.note && <p className="no-print">{report.note}</p>}

      {actionError && (
        <p className="status error no-print" role="alert">
          {actionError}
        </p>
      )}

      {needsStudent && <p className="empty">Choose a student to see their payments.</p>}

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={() => setRefreshCount((count) => count + 1)}>Try again</button>
        </>
      )}

      {!needsStudent && loading && !data && <p>Loading report...</p>}

      {!needsStudent && !error && shown && (
        <>
          {shown.subtitle && <h2>{shown.subtitle}</h2>}
          <p className="print-only">
            Smart Study Hall, {formatDate(shown.today)}. {describeFilters(report.filters, filters)}
          </p>

          <ReportTotals totals={shown.totals} />

          {shown.total === 0 ? (
            <p className="empty">Nothing found for these filters.</p>
          ) : (
            <ReportTable columns={shown.columns} rows={shown.rows} />
          )}

          {shown.total > 0 && (
            <div className="pagination no-print">
              <button
                className="secondary"
                onClick={() => setPage(data.page - 1)}
                disabled={loading || data.page <= 1}
              >
                Previous
              </button>
              <span>
                Page {data.page} of {data.totalPages} ({data.total}{' '}
                {data.total === 1 ? 'record' : 'records'})
              </span>
              <button
                className="secondary"
                onClick={() => setPage(data.page + 1)}
                disabled={loading || data.page >= data.totalPages}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

// The figures above the table. They cover all matching records, not only this page.
function ReportTotals({ totals }) {
  return (
    <div className="report-totals">
      {totals.map((group, index) => (
        <section key={group.title ?? index}>
          {group.title && <h2>{group.title}</h2>}
          <div className="counts">
            {group.items.map(({ label, value, type }) => (
              <Count
                key={label}
                label={label}
                value={type === 'rupees' ? formatRupees(value) : value}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

// The chosen filters as text, for the paper: "Month: Jan 2026. Cabin type: AC."
function describeFilters(filters, values) {
  return filters
    .filter(({ name, kind }) => kind !== 'student' && (values[name] || kind === 'select'))
    .map(({ name, label, kind, options }) => {
      let text = values[name];
      if (kind === 'select') text = options.find(([value]) => value === text)?.[1] ?? text;
      if (kind === 'month') text = formatMonth(text);
      if (kind === 'date') text = formatDate(text);
      return `${label}: ${text}.`;
    })
    .join(' ');
}
