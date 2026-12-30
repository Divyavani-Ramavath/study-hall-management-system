// Handles login, logout and "who am I?".
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import Admin from '../models/Admin.js';
import {
  COOKIE_NAME,
  TOKEN_LIFETIME,
  cookieOptions,
  loginCookieOptions,
} from '../config/auth.js';

// Used when the username does not exist, so that a wrong username takes
// as long as a wrong password. Otherwise the timing would reveal real usernames.
const DUMMY_HASH = bcrypt.hashSync('no-such-admin', 12);

// POST /api/auth/login
export async function login(req, res) {
  const { username, password } = req.body ?? {};

  // Only accept plain text. An object such as { "$ne": null } could
  // otherwise change the meaning of the database query.
  if (typeof username !== 'string' || typeof password !== 'string' || !username || !password) {
    return res.status(400).json({ message: 'Username and password are required' });
  }

  const admin = await Admin.findOne({ username: username.trim().toLowerCase() }).select(
    '+passwordHash'
  );
  const passwordMatches = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);

  if (!admin || !passwordMatches) {
    return res.status(401).json({ message: 'Invalid username or password' });
  }

  // The token holds only the admin's id. Signing it means nobody can change it.
  const token = jwt.sign({ id: admin.id }, process.env.JWT_SECRET, { expiresIn: TOKEN_LIFETIME });

  res.cookie(COOKIE_NAME, token, loginCookieOptions());
  res.json({ username: admin.username });
}

// POST /api/auth/logout
export function logout(req, res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
  res.json({ message: 'Logged out' });
}

// GET /api/auth/me (requireAdmin has already set req.admin)
export function getMe(req, res) {
  res.json({ username: req.admin.username });
}
