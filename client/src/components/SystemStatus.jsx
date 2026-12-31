// A small line that tells whether the server and the database are connected.
import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function SystemStatus() {
  const [health, setHealth] = useState(null); // the server's answer
  const [failed, setFailed] = useState(false);

  // The empty [] means: run once, when the page opens
  useEffect(() => {
    api('/health')
      .then(setHealth)
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <Line state="error" text="Server not connected" />;
  if (!health) return <Line state="" text="Checking server..." />;
  if (health.database !== 'connected') {
    return <Line state="error" text="Server connected, database not connected" />;
  }
  return <Line state="ok" text="Server and database connected" />;
}

function Line({ state, text }) {
  return (
    <p className="system-status">
      <span className={`dot ${state}`} />
      {text}
    </p>
  );
}
