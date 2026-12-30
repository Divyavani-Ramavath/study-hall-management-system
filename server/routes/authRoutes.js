// Auth routes that need a logged-in admin.
// Login is not here: it is public, so app.js lists it before requireAdmin.
import { Router } from 'express';
import { getMe, logout } from '../controllers/authController.js';

const router = Router();

router.get('/me', getMe); // GET /api/auth/me
router.post('/logout', logout); // POST /api/auth/logout

export default router;
