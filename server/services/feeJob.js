// Creates new fee records automatically: when the server starts, and every night.
import cron from 'node-cron';
import mongoose from 'mongoose';
import FeeDue from '../models/FeeDue.js';
import { syncAllFees } from './feeService.js';

async function runFeeJob() {
  if (mongoose.connection.readyState !== 1) {
    console.error('Fee records were not updated: the database is not connected');
    return;
  }

  try {
    await FeeDue.init(); // make sure the "one fee per due date" rule exists in MongoDB
    const { checked, withoutStartDate } = await syncAllFees();
    console.log(`Fee records are up to date (${checked} students checked)`);

    if (withoutStartDate > 0) {
      console.warn(`${withoutStartDate} active student(s) have no "Track fees from" date yet.`);
      console.warn('No fees are created for them. Run: npm run set-fee-start');
    }
  } catch (error) {
    console.error('Could not update the fee records:', error);
  }
}

export function startFeeJob() {
  // "5 0 * * *" = minute 5 of hour 0, every day
  cron.schedule('5 0 * * *', runFeeJob, { timezone: 'Asia/Kolkata' });
  return runFeeJob();
}
