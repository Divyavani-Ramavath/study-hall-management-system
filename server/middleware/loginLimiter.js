// Slows down password guessing: 10 failed logins per 15 minutes from one IP address.
// The count is kept in memory, so restarting the server resets it.
// Note for hosting: behind a proxy (Render, Nginx...), set Express "trust proxy",
// or all visitors will seem to share one IP address.
import { rateLimit } from 'express-rate-limit';

export default rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true, // only failed logins count
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many failed login attempts. Please try again in 15 minutes.' },
});
