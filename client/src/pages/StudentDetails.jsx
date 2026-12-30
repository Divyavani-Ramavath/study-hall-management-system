// Everything about one student. The id comes from the URL: /students/:id
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import StudentForm from '../components/StudentForm.jsx';
import { formatDate, formatRupees, TYPE_LABELS } from '../format.js';

export default function StudentDetails() {
  const { id } = useParams();
  const [student, setStudent] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);

  async function loadStudent() {
    setError('');
    try {
      setStudent(await api(`/students/${id}`));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadStudent();
  }, [id]);

  function handleSaved() {
    setEditing(false);
    loadStudent();
  }

  return (
    <>
      <p>
        <Link to="/students">Back to students</Link>
      </p>

      {error && (
        <>
          <p className="status error" role="alert">
            {error}
          </p>
          <button onClick={loadStudent}>Try again</button>
        </>
      )}

      {!error && !student && <p>Loading student...</p>}

      {!error && student && (
        <>
          <div className="page-header">
            <h1>{student.name}</h1>
            <button onClick={() => setEditing(true)}>Edit</button>
          </div>

          <section className="card">
            <h2>Details</h2>
            <dl className="details">
              <dt>Status</dt>
              <dd>
                <span className={`badge ${student.status.toLowerCase()}`}>{student.status}</span>
              </dd>
              <dt>Student number</dt>
              <dd>{student.studentNumber}</dd>
              <dt>Mobile</dt>
              <dd>{student.mobileNumber}</dd>
              <dt>Cabin</dt>
              <dd>
                {student.cabin
                  ? `${student.cabin.cabinNumber} (${TYPE_LABELS[student.cabin.type]})`
                  : 'None'}
              </dd>
              <dt>Monthly fee</dt>
              <dd>{student.cabin ? formatRupees(student.monthlyFee) : '-'}</dd>
              <dt>Joining date</dt>
              <dd>{formatDate(student.joiningDate)}</dd>
              <dt>Next due date</dt>
              <dd>{student.nextDueDate ? formatDate(student.nextDueDate) : '-'}</dd>
              <dt>WhatsApp reminders</dt>
              <dd>{student.whatsappConsent ? 'Agreed' : 'Not agreed'}</dd>
            </dl>
          </section>

          <section className="card">
            <h2>Payments</h2>
            <p>Fee payments are coming in the next phase.</p>
          </section>
        </>
      )}

      {editing && (
        <StudentForm student={student} onSaved={handleSaved} onClose={() => setEditing(false)} />
      )}
    </>
  );
}
