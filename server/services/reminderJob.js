// Sends the reminders automatically: every day at 10:00, and when the server starts.
import cron from 'node-cron';
import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import { REMINDER_END_HOUR, REMINDER_START_HOUR } from '../config/reminders.js';
import { getCurrentHour } from './dateService.js';
import { runReminders } from './reminderService.js';

async function runReminderJob() {
  if (mongoose.connection.readyState !== 1) {
    console.error('Reminders were not checked: the database is not connected');
    return;
  }

  try {
    await Notification.init(); // make sure the "no duplicates" rules exist in MongoDB
    const counts = await runReminders();
    const summary = Object.entries(counts).map(([status, number]) => `${number} ${status}`);
    console.log(`Reminders checked: ${summary.join(', ') || 'nothing to send'}`);
  } catch (error) {
    console.error('Could not run the reminders:', error.message);
  }
}

// Not early in the morning or late in the evening: nobody wants messages at night
export function isReminderTime(hour) {
  return hour >= REMINDER_START_HOUR && hour < REMINDER_END_HOUR;
}

export async function startReminderJob() {
  cron.schedule(`0 ${REMINDER_START_HOUR} * * *`, runReminderJob, { timezone: 'Asia/Kolkata' });

  // The server may have been off at 10:00
  if (isReminderTime(getCurrentHour())) await runReminderJob();
}
