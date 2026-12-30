// Answers Meta's calls to /api/webhooks/whatsapp.
import { getSetting } from '../config/whatsapp.js';
import { httpError } from '../middleware/errorMiddleware.js';
import { handleWebhook } from '../services/webhookService.js';

// GET: Meta calls this once, when you enter the webhook address in the App Dashboard
export function verifyWebhook(req, res) {
  const token = getSetting('WHATSAPP_VERIFY_TOKEN');
  const challenge = req.query['hub.challenge'];

  if (
    !token ||
    req.query['hub.mode'] !== 'subscribe' ||
    req.query['hub.verify_token'] !== token ||
    typeof challenge !== 'string'
  ) {
    throw httpError(403, 'Verification failed');
  }

  res.type('text/plain').send(challenge);
}

// POST: message statuses and replies. The signature has been checked already.
export async function receiveWebhook(req, res) {
  let body;
  try {
    body = JSON.parse(req.body.toString('utf8'));
  } catch {
    throw httpError(400, 'The body is not valid JSON');
  }

  // If this fails, the answer is an error and Meta sends the update again later
  await handleWebhook(body);
  res.sendStatus(200);
}
