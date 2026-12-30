// Controllers contain the code that answers a request.
import mongoose from 'mongoose';

export function getHealth(req, res) {
  // readyState 1 means "connected"
  const isConnected = mongoose.connection.readyState === 1;

  res.json({
    server: 'running',
    database: isConnected ? 'connected' : 'disconnected',
  });
}
