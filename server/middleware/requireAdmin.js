// Lets a request continue only if it comes from a logged-in admin.
import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import { COOKIE_NAME } from '../config/auth.js';

export default async function requireAdmin(req, res, next) {
  let payload;

  try {
    // Fails if the cookie is missing, changed or expired
    payload = jwt.verify(req.cookies[COOKIE_NAME], process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
  } catch {
    return res.status(401).json({ message: 'Please log in' });
  }

  // Check that this admin still exists
  const admin = await Admin.findById(payload.id);
  if (!admin) return res.status(401).json({ message: 'Please log in' });

  req.admin = admin; // later code can use req.admin
  next();
}
