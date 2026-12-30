// The only file that talks to WhatsApp (Meta's Cloud API).
import { getSetting } from '../config/whatsapp.js';

const TIMEOUT_MS = 15000;

// Error codes that Meta describes as a rate limit or a temporary problem:
// https://developers.facebook.com/documentation/business-messaging/whatsapp/support/error-codes
const TEMPORARY_CODES = [2, 4, 80007, 130429, 131000, 131016, 131056, 133004];

// Network errors that happen before anything was sent
const NOT_CONNECTED = ['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'UND_ERR_CONNECT_TIMEOUT'];

// Error texts are saved and shown, so make sure the access token is never in them
function hideToken(text) {
  const token = getSetting('WHATSAPP_ACCESS_TOKEN');
  return (token ? text.replaceAll(token, '[hidden]') : text).slice(0, 500);
}

// Sends one template message. It never throws, but always returns
// { status: 'Accepted' | 'Failed' | 'Unknown', messageId, error, isTemporary }.
// reference comes back in the webhook, so we can find our record even without a message id.
export async function sendTemplateMessage({ to, values, reference }) {
  const version = getSetting('WHATSAPP_API_VERSION');
  const phoneNumberId = getSetting('WHATSAPP_PHONE_NUMBER_ID');

  let response;
  let data;
  try {
    response = await fetch(`https://graph.facebook.com/${version}/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${getSetting('WHATSAPP_ACCESS_TOKEN')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to,
        type: 'template',
        template: {
          name: getSetting('WHATSAPP_TEMPLATE_NAME'),
          language: { code: getSetting('WHATSAPP_TEMPLATE_LANGUAGE') },
          components: [
            { type: 'body', parameters: values.map((text) => ({ type: 'text', text })) },
          ],
        },
        biz_opaque_callback_data: reference,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await response.json();
  } catch (error) {
    if (NOT_CONNECTED.includes(error.cause?.code)) {
      return { status: 'Failed', error: 'Could not connect to WhatsApp', isTemporary: true };
    }
    // A timeout or a broken answer: WhatsApp may have sent the message
    return { status: 'Unknown', error: hideToken(`No clear answer from WhatsApp: ${error.message}`) };
  }

  const messageId = data?.messages?.[0]?.id;
  if (response.ok && messageId) return { status: 'Accepted', messageId, error: '' };

  if (data?.error) {
    const { code, message, error_data: details } = data.error;
    return {
      status: 'Failed',
      error: hideToken(`${message ?? 'WhatsApp refused the message'} ${details?.details ?? ''}`.trim()),
      isTemporary: TEMPORARY_CODES.includes(code) || response.status === 429,
    };
  }

  return { status: 'Unknown', error: `Unexpected answer from WhatsApp (status ${response.status})` };
}
