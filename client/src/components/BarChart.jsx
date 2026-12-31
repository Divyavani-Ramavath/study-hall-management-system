// A simple bar chart made of HTML: one row for each month, with the exact amount as text.
import { formatMonth, formatRupees } from '../format.js';

export default function BarChart({ months }) {
  // The longest bar fills the whole width. "1" prevents dividing by 0 when nothing was collected.
  const highest = Math.max(1, ...months.map(({ amount }) => amount));

  return (
    <ul className="bar-chart">
      {months.map(({ month, amount }) => (
        <li key={month}>
          <span>{formatMonth(month)}</span>
          <div className="track">
            <div className="bar" style={{ width: `${(amount / highest) * 100}%` }} />
          </div>
          <span className="amount">{formatRupees(amount)}</span>
        </li>
      ))}
    </ul>
  );
}
