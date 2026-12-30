// The login form. It is the only page a logged-out visitor can see.
import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Login() {
  const { admin, loading, login } = useAuth();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err.message);
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <p className="center-page">Loading...</p>;

  // Already logged in, or login just succeeded
  if (admin) return <Navigate to={location.state?.from ?? '/'} replace />;

  return (
    <div className="center-page">
      <form className="card login" onSubmit={handleSubmit}>
        <h1>Smart Study Hall</h1>

        <label htmlFor="username">Username</label>
        <input
          id="username"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
          autoComplete="username"
          autoFocus
          required
        />

        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />

        {error && (
          <p className="status error" role="alert">
            {error}
          </p>
        )}

        <button disabled={submitting}>{submitting ? 'Logging in...' : 'Log in'}</button>
      </form>
    </div>
  );
}
