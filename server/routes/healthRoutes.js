// Routes decide which controller function handles which URL.
import { Router } from 'express';
import { getHealth } from '../controllers/healthController.js';

const router = Router();

// GET /api/health
router.get('/', getHealth);

export default router;
