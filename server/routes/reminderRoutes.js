// Reminder routes. app.js adds them below requireAdmin, so they all need a login.
// The manual reminder is in feeRoutes.js: POST /api/fees/:id/remind
import { Router } from 'express';
import {
  listNotifications,
  previewReminders,
  runTodaysReminders,
} from '../controllers/reminderController.js';

const router = Router();

router.get('/notifications', listNotifications); // GET /api/notifications
router.get('/reminders/preview', previewReminders); // GET /api/reminders/preview
router.post('/reminders/run', runTodaysReminders); // POST /api/reminders/run

export default router;
