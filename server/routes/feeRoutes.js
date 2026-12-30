// Fee routes. app.js adds them below requireAdmin, so they all need a login.
// The fees of one student are in studentRoutes.js: GET /api/students/:id/fees
import { Router } from 'express';
import {
  addPayment,
  cancelFeePayment,
  getFeeSummary,
  listFees,
} from '../controllers/feeController.js';
import { remindFee } from '../controllers/reminderController.js';

const router = Router();

router.get('/', listFees); // GET /api/fees
router.get('/summary', getFeeSummary); // GET /api/fees/summary
router.post('/:id/payments', addPayment); // POST /api/fees/:id/payments
router.post('/:id/payments/:paymentId/cancel', cancelFeePayment);
router.post('/:id/remind', remindFee); // POST /api/fees/:id/remind

export default router;
