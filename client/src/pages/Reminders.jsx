// WhatsApp reminders: test or live mode, today's preview, the run button and the history.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, postJson } from '../api.js';
import ReminderHistory from '../components/ReminderHistory.jsx';
import { formatDate, formatRupees } from '../format.js';

export default function Reminders() {
  // { mode, allowedNumbers, date, toSend, skipped } from the server
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState('');
  const [runError, setRunError] = useState('');
  const [runCount, setRunCount] = useState(0); // +1 after each run, reloads the history

  async function loadPreview() {
    setError('');
    try {
      setPreview(await api('/reminders/preview'));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadPreview();
  }, []);

  async function handleRun() {
    const number = preview.toSend.length;
    const question =
      preview.mode === 'live'
        ? `LIVE MODE: send ${number} real WhatsApp message(s) now?`
        : `Test mode: create ${number} simulated reminder(s)? Nothing is sent.`;
    if (!window.confirm(question)) return;

    setResult('');
    setRunError('');
    setRunning(true);
    try {
      const { counts } = await postJson('/reminders/run');
      const parts = Object.entries(counts).map(([status, count]) => `${count} ${status}`);
      setResult(`Finished: ${parts.join(', ') || 'nothing to send'}`);
    } catch (err) {
      setRunError(err.message);
    } finally {
      setRunning(false);
      setRunCount((count) => count + 1);
      loadPreview();
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Reminders</h1>
        <button onClick={handleRun} disabled={running || !preview || preview.toSend.length === 0}>
          {running ? 'Running...' : "Run today's reminders"}
        </button>
      </div>

      {preview?.mode === 'test' && (
        <p className="status mode-test">
          <strong>Test mode.</strong> No real WhatsApp messages are sent. Reminders are saved as
          &quot;Simulated&quot;.
        </p>
      )}
      {preview?.mode === 'live' && (
        <p className="status error">
          <strong>Live mode.</strong> Real WhatsApp messages are sent
          {preview.allowedNumbers > 0
            ? `, but only to the ${preview.allowedNumbers} number(s) in WHATSAPP_ALLOWED_NUMBERS.`
            : ' to every student who agreed.'}
        </p>
      )}

      {result && (
        <p className="status ok" role="status">
          {result}
        </p>
      )}
      {runError && (
        <p className="status error" role="alert">
          {runError}
        </p>
      )}

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={loadPreview}>Try again</button>
        </>
      )}

      {!error && !preview && <p>Loading today&apos;s reminders...</p>}

      {!error && preview && (
        <>
          <h2>
            Today, {formatDate(preview.date)}: {preview.toSend.length} to send
          </h2>
          {preview.toSend.length === 0 ? (
            <p className="empty">Nobody needs a reminder right now.</p>
          ) : (
            <PreviewTable items={preview.toSend} />
          )}

          {preview.skipped.length > 0 && (
            <>
              <h2>Skipped: {preview.skipped.length}</h2>
              <PreviewTable items={preview.skipped} showReason />
            </>
          )}
        </>
      )}

      <h2>Reminder history</h2>
      {/* A new key makes React load the history again after a run */}
      <ReminderHistory key={runCount} />
    </>
  );
}

function PreviewTable({ items, showReason = false }) {
  return (
    <div className="table-scroll">
      <table className="table wide">
        <thead>
          <tr>
            <th>Student</th>
            <th>Mobile</th>
            <th>Cabin</th>
            <th>Fee due</th>
            <th>Remaining</th>
            {showReason ? <th>Why skipped</th> : <th>Reminder</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.feeId}>
              <td data-label="Student" className="long-text">
                {item.studentId ? (
                  <Link to={`/students/${item.studentId}`}>{item.studentName}</Link>
                ) : (
                  item.studentName
                )}
              </td>
              <td data-label="Mobile">{item.mobileNumber}</td>
              <td data-label="Cabin">{item.cabinNumber}</td>
              <td data-label="Fee due">{formatDate(item.dueDate)}</td>
              <td data-label="Remaining">{formatRupees(item.remainingAmount)}</td>
              {showReason ? (
                <td data-label="Why skipped" className="long-text">
                  {item.skipReason}
                </td>
              ) : (
                <td data-label="Reminder">Day {item.reminderDay}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
