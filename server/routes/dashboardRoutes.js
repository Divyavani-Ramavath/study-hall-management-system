// Dashboard route. app.js adds it below requireAdmin, so it needs a login.
import { Router } from 'express';
import { showDashboard } from '../controllers/dashboardController.js';

const router = Router();

router.get('/', showDashboard); // GET /api/dashboard

export default router;
