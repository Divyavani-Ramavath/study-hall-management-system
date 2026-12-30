// Builds the Express app. The order matters: a request goes from top to bottom.
import express from 'express';
import healthRoutes from './routes/healthRoutes.js';
import { notFound, errorHandler } from './middleware/errorMiddleware.js';

const app = express();

// Lets us read JSON sent in a request body (req.body)
app.use(express.json());

// API routes. Later phases add more lines here.
app.use('/api/health', healthRoutes);

// These two must stay last
app.use(notFound); // no route above matched
app.use(errorHandler); // something above threw an error

export default app;
