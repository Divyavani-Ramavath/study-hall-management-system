// Settings for the login token (JWT) and the cookie that carries it.
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export const COOKIE_NAME = 'token';
export const TOKEN_LIFETIME = '1d';

// Stops the server if JWT_SECRET is missing or easy to guess.
// Anyone who knows the secret could create their own login token.
export function checkJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    console.error('\nCONFIG ERROR: JWT_SECRET is missing or shorter than 32 characters.');
    console.error('Add a long random JWT_SECRET to server/.env (see the README), then start again.\n');
    process.exit(1);
  }
}

// The same options are needed to set the cookie and to clear it
export function cookieOptions() {
  return {
    httpOnly: true, // JavaScript in the browser cannot read the cookie
    sameSite: 'lax', // other websites cannot send POST requests with it
    secure: process.env.NODE_ENV === 'production', // HTTPS only in production
  };
}

export function loginCookieOptions() {
  return { ...cookieOptions(), maxAge: ONE_DAY_MS };
}
