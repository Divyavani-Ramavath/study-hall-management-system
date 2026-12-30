// Asks the server for its status and shows the result.
import { useEffect, useState } from 'react';

export default function Dashboard() {
  const [health, setHealth] = useState(null); // the server's answer
  const [error, setError] = useState(''); // message if the call failed
  const [loading, setLoading] = useState(true);

  async function checkHealth() {
    setLoading(true);
    setError('');
    setHealth(null);

    try {
      const response = await fetch('/api/health');
      if (!response.ok) throw new Error(`Status ${response.status}`);
      setHealth(await response.json());
    } catch {
      setError('Cannot reach the server. Check the terminal where "npm run dev" is running.');
    } finally {
      setLoading(false);
    }
  }

  // The empty [] means: run once, when the page opens
  useEffect(() => {
    checkHealth();
  }, []);

  return (
    <>
      <h1>Dashboard</h1>

      <section className="card">
        <h2>System status</h2>

        {loading && <p>Checking...</p>}
        {error && <p className="status error">{error}</p>}
        {health && (
          <>
            <p className="status ok">Server connected</p>
            {health.database === 'connected' ? (
              <p className="status ok">Database connected</p>
            ) : (
              <p className="status error">
                Database not connected. Check MONGODB_URI in server/.env and read the error in the
                terminal.
              </p>
            )}
          </>
        )}

        <button onClick={checkHealth} disabled={loading}>
          Check again
        </button>
      </section>
    </>
  );
}
