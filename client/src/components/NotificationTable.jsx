// Table of reminders, used on the Reminders page and on the student details page.
import { badgeClass, formatDate, formatDateTime, formatRupees } from '../format.js';

export default function NotificationTable({ notifications }) {
  return (
    <div className="table-scroll">
      <table className="table wide">
        <thead>
          <tr>
            <th>Created</th>
            <th>Student</th>
            <th>Mobile</th>
            <th>Fee due</th>
            <th>Remaining</th>
            <th>Reminder</th>
            <th>Status</th>
            <th>Message</th>
          </tr>
        </thead>
        <tbody>
          {notifications.map((item) => (
            <tr key={item.id}>
              <td data-label="Created">{formatDateTime(item.createdAt)}</td>
              <td data-label="Student" className="long-text">
                {item.studentName}
              </td>
              <td data-label="Mobile">{item.mobileNumber}</td>
              <td data-label="Fee due">{formatDate(item.dueDate)}</td>
              <td data-label="Remaining">{formatRupees(item.remainingAmount)}</td>
              <td data-label="Reminder">
                {item.type === 'Manual' ? 'Manual' : `Automatic, day ${item.reminderDay}`}
              </td>
              <td data-label="Status" className="long-text">
                <span className={badgeClass(item.status)}>{item.status}</span>
                {item.error && <small className="reason">{item.error}</small>}
              </td>
              <td data-label="Message">
                {/* <details> is the browser's own "click to open" element */}
                <details>
                  <summary>Show</summary>
                  <p className="message-text">{item.text}</p>
                </details>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
