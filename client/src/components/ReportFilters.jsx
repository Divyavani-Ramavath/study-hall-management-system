// The filters above a report. Which ones to show is described in reports.js.
import StudentPicker from './StudentPicker.jsx';

export default function ReportFilters({ filters, values, onChange }) {
  return (
    <div className="filters no-print">
      {filters.map((filter) => (
        <Filter
          key={filter.name}
          filter={filter}
          value={values[filter.name]}
          onChange={(value) => onChange(filter.name, value)}
        />
      ))}
    </div>
  );
}

function Filter({ filter, value, onChange }) {
  const { label, kind } = filter;
  const handleChange = (event) => onChange(event.target.value);

  switch (kind) {
    case 'student':
      return <StudentPicker onPick={onChange} />;
    case 'search':
      return (
        <input
          type="search"
          value={value}
          onChange={handleChange}
          placeholder={filter.placeholder}
          aria-label={filter.placeholder}
          maxLength={100}
        />
      );
    case 'select':
      return (
        <select value={value} onChange={handleChange} aria-label={label}>
          {filter.options.map(([optionValue, text]) => (
            <option key={optionValue} value={optionValue}>
              {text}
            </option>
          ))}
        </select>
      );
    default: // month and date
      return (
        <label className="date-filter">
          {label}
          <input
            type={kind}
            value={value}
            max={filter.max?.()}
            required={kind === 'month'} // a month is always needed, so it has no "clear" button
            // Clearing the box keeps the month that was chosen before
            onChange={(event) => (event.target.value || kind === 'date') && handleChange(event)}
          />
        </label>
      );
  }
}
