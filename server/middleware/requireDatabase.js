// Gives a quick, clear answer when the database is down,
// instead of leaving the browser waiting.
import mongoose from 'mongoose';

export default function requireDatabase(req, res, next) {
  if (mongoose.connection.readyState === 1) return next();

  res.status(503).json({
    message: 'Database not connected. Check MONGODB_URI in server/.env and read the terminal.',
  });
}
