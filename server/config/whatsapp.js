// Settings for Meta's WhatsApp Business Cloud API. The values come from server/.env.

// The text of the message. It must be the same as the template approved by Meta,
// where the four values are {{1}}, {{2}}, {{3}} and {{4}}. Meta sends its own copy of the
// text; this one is for the reminder history.
export function buildMessageText([studentName, cabinNumber, amount, dueDate]) {
  return (
    `Hello ${studentName}, this is a reminder about your study hall fee for cabin ${cabinNumber}. ` +
    `The remaining amount is ${amount} and the due date is ${dueDate}. ` +
    'Please pay at the office. Reply STOP to stop these reminders.'
  );
}

const REQUIRED_IN_LIVE_MODE = [
  'WHATSAPP_API_VERSION',
  'WHATSAPP_PHONE_NUMBER_ID',
  'WHATSAPP_ACCESS_TOKEN',
  'WHATSAPP_APP_SECRET',
  'WHATSAPP_VERIFY_TOKEN',
  'WHATSAPP_TEMPLATE_NAME',
  'WHATSAPP_TEMPLATE_LANGUAGE',
];

// Reads one setting. A placeholder that was not replaced counts as empty.
export function getSetting(name) {
  const value = process.env[name]?.trim() ?? '';
  return value === 'replace_me' ? '' : value;
}

// Only the exact word "live" sends real messages
export function isLiveMode() {
  return getSetting('WHATSAPP_MODE') === 'live';
}

// Optional safety list: if it is filled in, live mode sends only to these numbers.
// Example: +919876543210,+919812345678
export function getAllowedNumbers() {
  return getSetting('WHATSAPP_ALLOWED_NUMBERS')
    .split(',')
    .map((number) => number.trim())
    .filter(Boolean);
}

// Stops the server if the settings cannot work
export function checkWhatsAppSettings() {
  const mode = getSetting('WHATSAPP_MODE');
  const problems = [];

  if (!['', 'test', 'live'].includes(mode)) {
    problems.push('WHATSAPP_MODE must be "test" or "live".');
  }
  if (mode === 'live') {
    const missing = REQUIRED_IN_LIVE_MODE.filter((name) => !getSetting(name));
    if (missing.length > 0) problems.push(`Live mode needs: ${missing.join(', ')}.`);

    const version = getSetting('WHATSAPP_API_VERSION');
    if (version && !/^v\d+\.\d+$/.test(version)) {
      problems.push('WHATSAPP_API_VERSION must look like v27.0.');
    }
    if (getAllowedNumbers().some((number) => !/^\+91\d{10}$/.test(number))) {
      problems.push('WHATSAPP_ALLOWED_NUMBERS must look like +919876543210,+919812345678.');
    }
  }

  if (problems.length > 0) {
    console.error('\nCONFIG ERROR: the WhatsApp settings in server/.env are not complete.');
    problems.forEach((problem) => console.error(problem));
    console.error('Fix them, or set WHATSAPP_MODE=test, then start again.\n');
    process.exit(1);
  }

  if (mode !== 'live') {
    console.log('WhatsApp: TEST mode, no real messages are sent');
  } else {
    const allowed = getAllowedNumbers().length;
    console.log(
      `WhatsApp: LIVE mode, real messages are sent${allowed ? ` to ${allowed} allowed number(s) only` : ''}`
    );
  }
}
