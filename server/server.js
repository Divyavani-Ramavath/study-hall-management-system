// Starting point of the server: loads settings, starts Express, connects to MongoDB.
import dotenv from 'dotenv';
import app from './app.js';
import { checkJwtSecret } from './config/auth.js';
import connectDB from './config/db.js';
import { checkWhatsAppSettings } from './config/whatsapp.js';
import { startFeeJob } from './services/feeJob.js';
import { startReminderJob } from './services/reminderJob.js';

// Copy the values from server/.env into process.env
dotenv.config({ quiet: true });
checkJwtSecret();
checkWhatsAppSettings();

const PORT = process.env.PORT || 5000;

app.listen(PORT, (error) => {
  if (error) {
    console.error(`Could not start the server on port ${PORT}: ${error.message}`);
    process.exit(1);
  }
  console.log(`Server running at http://localhost:${PORT}`);
});

// The server keeps running even if this fails,
// so that /api/health can report the database problem.
await connectDB();

// Create the fee records that are missing, now and every night
await startFeeJob();

// Send reminders every day at 10:00, and now if it is daytime
await startReminderJob();
