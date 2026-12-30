// Checks that a webhook really comes from Meta. Meta signs the body with our app secret,
// so we calculate the same signature and compare the two.
import crypto from 'node:crypto';
import { getSetting } from '../config/whatsapp.js';

export default function verifyWebhookSignature(req, res, next) {
  const secret = getSetting('WHATSAPP_APP_SECRET');
  const received = Buffer.from(req.get('X-Hub-Signature-256') ?? '');

  // req.body holds the raw bytes here, exactly as they arrived (see webhookRoutes.js)
  if (secret && Buffer.isBuffer(req.body)) {
    const hash = crypto.createHmac('sha256', secret).update(req.body).digest('hex');
    const expected = Buffer.from(`sha256=${hash}`);

    // timingSafeEqual always takes equally long, so the time reveals nothing about the signature
    if (received.length === expected.length && crypto.timingSafeEqual(received, expected)) {
      return next();
    }
  }

  res.status(401).json({ message: 'Invalid signature' });
}
