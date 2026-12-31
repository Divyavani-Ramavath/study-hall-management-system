// A small box with a number and its label, used at the top of list pages.
// With "to", the box is a link to another page.
import { Link } from 'react-router-dom';

export default function Count({ label, value, to }) {
  if (to) {
    return (
      <Link className="count" to={to}>
        <strong>{value}</strong>
        <span>{label}</span>
      </Link>
    );
  }

  return (
    <div className="count">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}
