// Webhook routes for Meta. They have no admin login: the POST is protected by a signature.
import express, { Router } from 'express';
import { receiveWebhook, verifyWebhook } from '../controllers/webhookController.js';
import requireDatabase from '../middleware/requireDatabase.js';
import verifyWebhookSignature from '../middleware/verifyWebhookSignature.js';

const router = Router();

router.get('/', verifyWebhook); // GET /api/webhooks/whatsapp

// express.raw keeps the body as raw bytes, which the signature check needs
router.post(
  '/',
  express.raw({ type: () => true, limit: '3mb' }),
  verifyWebhookSignature,
  requireDatabase,
  receiveWebhook
); // POST /api/webhooks/whatsapp

export default router;
