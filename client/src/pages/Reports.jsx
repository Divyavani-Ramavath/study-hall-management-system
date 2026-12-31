// The list of all reports. Each one opens on its own page, see Report.jsx.
import { Link } from 'react-router-dom';
import { REPORTS } from '../reports.js';

export default function Reports() {
  return (
    <>
      <h1>Reports</h1>
      <div className="report-links">
        {Object.entries(REPORTS).map(([name, report]) => (
          <Link key={name} to={`/reports/${name}`}>
            <strong>{report.title}</strong>
            {report.description}
          </Link>
        ))}
      </div>
    </>
  );
}
