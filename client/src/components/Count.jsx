// A small box with a number and its label, used at the top of list pages.
export default function Count({ label, value }) {
  return (
    <div className="count">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}
