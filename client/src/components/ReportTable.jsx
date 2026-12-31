// The table of a report, also used for the short lists on the dashboard.
// The server sends the columns: { key, label, type }. The type decides how a value looks.
import { Link } from 'react-router-dom';
import { badgeClass, formatDate, formatDateTime, formatRupees } from '../format.js';

const isNumber = (type) => type === 'rupees' || type === 'number';

function formatValue(value, type) {
  if (value === null || value === undefined || value === '') return '-';

  switch (type) {
    case 'rupees':
      return formatRupees(value);
    case 'date':
      return formatDate(value);
    case 'moment':
      return formatDateTime(value);
    case 'status':
      return <span className={badgeClass(value)}>{value}</span>;
    default:
      return value;
  }
}

export default function ReportTable({ columns, rows }) {
  return (
    <div className="table-scroll">
      <table className="table wide">
        <thead>
          <tr>
            {columns.map(({ key, label, type }) => (
              <th key={key} className={isNumber(type) ? 'right' : ''}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id} className={row.isCancelled ? 'cancelled' : ''}>
              {columns.map(({ key, label, type }) => (
                <td key={key} data-label={label} className={getCellClass(key, type)}>
                  {key === 'student' && row.studentId ? (
                    <Link to={`/students/${row.studentId}`}>{row.student}</Link>
                  ) : (
                    formatValue(row[key], type)
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function getCellClass(key, type) {
  if (key === 'cancelled') return 'right amount'; // "amount" gets a line through it
  if (isNumber(type)) return 'right';
  return key === 'student' || key === 'details' ? 'long-text' : '';
}
