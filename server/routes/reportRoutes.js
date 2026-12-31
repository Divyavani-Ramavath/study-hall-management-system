// Report routes. app.js adds them below requireAdmin, so they all need a login.
// There are only GET routes: a report never changes any data.
import { Router } from 'express';
import { downloadReport, showReport } from '../controllers/reportController.js';

const router = Router();

router.get('/:name', showReport); // GET /api/reports/overdue
router.get('/:name/csv', downloadReport); // GET /api/reports/overdue/csv

export default router;
