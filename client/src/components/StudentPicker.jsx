// Finds a student by name, number or cabin. Calls onPick with the id of the chosen student.
import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function StudentPicker({ onPick }) {
  const [search, setSearch] = useState('');
  const [result, setResult] = useState(null); // { students, total } from the server
  const [error, setError] = useState('');

  useEffect(() => {
    setResult(null);
    setError('');
    if (!search.trim()) return undefined;
    let outdated = false;

    async function findStudents() {
      try {
        const answer = await api(`/students?${new URLSearchParams({ search, limit: 8 })}`);
        if (!outdated) setResult(answer);
      } catch (err) {
        if (!outdated) setError(err.message);
      }
    }

    const timer = setTimeout(findStudents, 250);
    return () => {
      outdated = true;
      clearTimeout(timer);
    };
  }, [search]);

  function handlePick(student) {
    onPick(student.id);
    setSearch('');
  }

  return (
    <>
      <input
        type="search"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder="Find a student: name, student number or cabin"
        aria-label="Find a student: name, student number or cabin"
        maxLength={100}
      />
      {error && (
        <p className="status error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div className="student-results">
          {result.total === 0 && <span>No student found.</span>}
          {result.students.map((student) => (
            <button key={student.id} className="secondary" onClick={() => handlePick(student)}>
              {student.name} ({student.studentNumber})
              {student.status === 'Inactive' && ', Inactive'}
            </button>
          ))}
          {result.total > result.students.length && (
            <span>and {result.total - result.students.length} more. Type more letters.</span>
          )}
        </div>
      )}
    </>
  );
}
