// Builds the Express app. The order matters: a request goes from top to bottom.
import express from 'express';
import cookieParser from 'cookie-parser';
import healthRoutes from './routes/healthRoutes.js';
import authRoutes from './routes/authRoutes.js';
import cabinRoutes from './routes/cabinRoutes.js';
import studentRoutes from './routes/studentRoutes.js';
import feeRoutes from './routes/feeRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import reminderRoutes from './routes/reminderRoutes.js';
import webhookRoutes from './routes/webhookRoutes.js';
import { login } from './controllers/authController.js';
import loginLimiter from './middleware/loginLimiter.js';
import requireDatabase from './middleware/requireDatabase.js';
import requireAdmin from './middleware/requireAdmin.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';

const app = express();

// Before express.json(), because the signature check needs the unchanged body.
// PUBLIC: called by Meta, protected by a signature instead of a login.
app.use('/api/webhooks/whatsapp', webhookRoutes);

app.use(express.json()); // lets us read JSON sent in a request body (req.body)
app.use(cookieParser()); // lets us read cookies (req.cookies)

// PUBLIC routes: no login needed
app.use('/api/health', healthRoutes);
app.post('/api/auth/login', requireDatabase, loginLimiter, login);

// Everything under /api below this line needs a logged-in admin
app.use('/api', requireDatabase, requireAdmin);

// PROTECTED routes. Later phases add more lines here.
app.use('/api/auth', authRoutes);
app.use('/api/cabins', cabinRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/fees', feeRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api', reminderRoutes); // /api/notifications and /api/reminders

// These two must stay last
app.use(notFound); // no route above matched
app.use(errorHandler); // something above threw an error

export default app;
