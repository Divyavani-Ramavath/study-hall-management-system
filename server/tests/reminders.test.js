// Automated tests for the WhatsApp reminders. Run them with: npm test
// No real message can be sent: fetch is replaced by a fake WhatsApp below, and all
// WhatsApp settings are fake. Like fees.test.js, they use the "study_hall_test" database.
import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import mongoose from 'mongoose';

// Set before dotenv runs, because dotenv does not replace existing values.
// So the real settings in server/.env are never used here.
Object.assign(process.env, {
  WHATSAPP_MODE: 'live',
  WHATSAPP_API_VERSION: 'v27.0',
  WHATSAPP_PHONE_NUMBER_ID: '111',
  WHATSAPP_ACCESS_TOKEN: 'fake-token',
  WHATSAPP_APP_SECRET: 'fake-secret',
  WHATSAPP_VERIFY_TOKEN: 'fake-verify-token',
  WHATSAPP_TEMPLATE_NAME: 'fee_reminder',
  WHATSAPP_TEMPLATE_LANGUAGE: 'en',
  WHATSAPP_ALLOWED_NUMBERS: '',
});
dotenv.config({ quiet: true });

const { default: app } = await import('../app.js');
const { default: Cabin } = await import('../models/Cabin.js');
const { default: FeeDue } = await import('../models/FeeDue.js');
const { default: Notification } = await import('../models/Notification.js');
const { default: Student } = await import('../models/Student.js');
const { getReminderDay, getReminderPlan, runReminders, sendManualReminder } = await import(
  '../services/reminderService.js'
);
const { isReminderTime } = await import('../services/reminderJob.js');

const TEST_DATABASE = 'study_hall_test';
const uri = process.env.MONGODB_URI;
const options = { skip: uri ? false : 'MONGODB_URI is missing in server/.env' };
const NO_WAITING = [0, 0, 0]; // retry at once, so the tests are fast
const DUE = '2026-02-10';

// ---------- The fake WhatsApp ----------

const realFetch = globalThis.fetch; // only for calls to our own server
let sentMessages = []; // everything the app tried to send
let answerMessage; // decides how the fake WhatsApp answers

const accept = () => Response.json({ messages: [{ id: `wamid.${sentMessages.length}` }] });
const refuse = (code) => () =>
  Response.json({ error: { code, message: `Error ${code}` } }, { status: 400 });

globalThis.fetch = async (url, request) => {
  assert.equal(url, 'https://graph.facebook.com/v27.0/111/messages');
  assert.equal(request.headers.Authorization, 'Bearer fake-token');
  const message = JSON.parse(request.body);
  sentMessages.push(message);
  return answerMessage(message);
};

// ---------- Setup ----------

let server;
let webhookUrl;

async function clearTestData() {
  assert.equal(mongoose.connection.name, TEST_DATABASE);
  const models = [Cabin, Student, FeeDue, Notification];
  await Promise.all(models.map((model) => model.deleteMany()));
}

before(async () => {
  if (!uri) return;
  await mongoose.connect(uri, { dbName: TEST_DATABASE, serverSelectionTimeoutMS: 10000 });
  await Promise.all([Cabin, Student, FeeDue, Notification].map((model) => model.init()));
  await new Promise((resolve) => {
    server = app.listen(0, resolve); // 0 = any free port
  });
  webhookUrl = `http://localhost:${server.address().port}/api/webhooks/whatsapp`;
});

beforeEach(async () => {
  process.env.WHATSAPP_MODE = 'live';
  process.env.WHATSAPP_ALLOWED_NUMBERS = '';
  sentMessages = [];
  answerMessage = accept;
  if (uri) await clearTestData();
});

after(async () => {
  if (!uri) return;
  await clearTestData();
  await mongoose.disconnect();
  server.close();
});

// ---------- Helpers ----------

let studentCount = 0;

// Creates a student with one unpaid fee of 1500, due on 10 February 2026
async function addStudentWithFee(changes = {}, payments = []) {
  studentCount += 1;
  const cabin = await Cabin.create({ cabinNumber: `R-${studentCount}`, type: 'AC' });
  const student = await Student.create({
    name: 'Ravi',
    studentNumber: `R-${studentCount}`,
    mobileNumber: '+919876543210',
    cabin: cabin.id,
    joiningDate: DUE,
    feesTrackedFrom: DUE,
    whatsappConsent: true,
    ...changes,
  });
  const fee = await FeeDue.create({
    student: student.id,
    dueDate: DUE,
    amount: 1500,
    cabinNumber: cabin.cabinNumber,
    cabinType: 'AC',
    payments: payments.map((amount, index) => ({
      amount,
      date: DUE,
      method: 'Cash',
      requestId: `r-${index}`,
    })),
  });
  return { student, fee };
}

const run = (today) => runReminders(today, NO_WAITING);
const getValues = (message) => message.template.components[0].parameters.map((item) => item.text);

// Sends a webhook to our server, signed like Meta does
async function sendWebhook(value, secret = 'fake-secret') {
  const body = JSON.stringify({ entry: [{ changes: [{ field: 'messages', value }] }] });
  const hash = crypto.createHmac('sha256', secret).update(body).digest('hex');
  const response = await realFetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Hub-Signature-256': `sha256=${hash}` },
    body,
  });
  return response.status;
}

// ---------- Who gets a reminder ----------

test('reminder days: on the due date, after 3 and after 7 days', () => {
  assert.equal(getReminderDay(DUE, '2026-02-09'), null);
  assert.equal(getReminderDay(DUE, '2026-02-10'), 0);
  assert.equal(getReminderDay(DUE, '2026-02-12'), 0);
  assert.equal(getReminderDay(DUE, '2026-02-13'), 3);
  assert.equal(getReminderDay(DUE, '2026-02-17'), 7);
  assert.equal(getReminderDay(DUE, '2026-05-01'), 7);
});

test('at server start, reminders run only from 10:00 to 20:00', () => {
  assert.deepEqual([9, 10, 19, 20].map(isReminderTime), [false, true, true, false]);
});

test('the message has the four values, for a part-paid fee the remaining amount', options, async () => {
  const { fee } = await addStudentWithFee({ name: 'Ravi  \n Kumar' }, [500]);
  assert.deepEqual(await run(DUE), { Accepted: 1 });

  const [message] = sentMessages;
  assert.equal(message.to, '+919876543210');
  assert.equal(message.template.name, 'fee_reminder');
  assert.deepEqual(getValues(message), ['Ravi Kumar', fee.cabinNumber, '₹1,000', '10/02/2026']);

  const saved = await Notification.findOne();
  assert.equal(saved.status, 'Accepted');
  assert.equal(saved.messageId, 'wamid.1');
  assert.equal(saved.remainingAmount, 1000);
});

test('paid fees are skipped', options, async () => {
  await addStudentWithFee({}, [1000, 500]);
  assert.deepEqual(await run(DUE), {});
  assert.equal(sentMessages.length, 0);
});

test('a fee paid during the run gets no message', options, async () => {
  await addStudentWithFee();
  await addStudentWithFee();
  // While the first message is sent, both fees are paid
  answerMessage = async () => {
    const payment = { amount: 1500, date: DUE, method: 'Cash', requestId: 'late' };
    await FeeDue.updateMany({}, { $push: { payments: payment } });
    return accept();
  };
  assert.deepEqual(await run(DUE), { Accepted: 1, Skipped: 1 });
  assert.equal(sentMessages.length, 1);
});

test('no consent and inactive students are skipped, with a reason', options, async () => {
  await addStudentWithFee({ whatsappConsent: false });
  await addStudentWithFee({ status: 'Inactive', cabin: null });

  const reasons = (await getReminderPlan(DUE)).map((item) => item.skipReason).sort();
  assert.deepEqual(reasons, [
    'Student has not agreed to WhatsApp messages',
    'Student is inactive',
  ]);
  assert.deepEqual(await run(DUE), { Skipped: 2 });
  assert.equal(sentMessages.length, 0);
});

test('the safety list allows only the listed numbers', options, async () => {
  process.env.WHATSAPP_ALLOWED_NUMBERS = '+919000000001';
  await addStudentWithFee();
  await addStudentWithFee({ mobileNumber: '+919000000001' });
  assert.deepEqual(await run(DUE), { Skipped: 1, Accepted: 1 });
  assert.deepEqual(sentMessages.map((message) => message.to), ['+919000000001']);
});

// ---------- No duplicates ----------

test('running twice, or at the same moment, sends only once', options, async () => {
  await addStudentWithFee();
  await Promise.all([run(DUE), run(DUE), run(DUE)]);
  await run(DUE);
  assert.equal(sentMessages.length, 1);
  assert.equal(await Notification.countDocuments(), 1);
});

test('missed days: only the latest reminder is sent', options, async () => {
  await addStudentWithFee();
  await run('2026-02-18'); // the server was off on day 0, 3 and 7
  assert.equal(sentMessages.length, 1);
  const saved = await Notification.findOne();
  assert.equal(saved.reminderDay, 7);
  assert.equal(saved.scheduledDate, '2026-02-17');
});

test('normal days: one reminder on day 0, 3 and 7', options, async () => {
  await addStudentWithFee();
  for (let day = 10; day <= 25; day += 1) await run(`2026-02-${day}`);
  const days = (await Notification.find().sort({ reminderDay: 1 })).map((item) => item.reminderDay);
  assert.deepEqual(days, [0, 3, 7]);
});

test('test mode sends nothing, and does not block a live reminder later', options, async () => {
  await addStudentWithFee();
  process.env.WHATSAPP_MODE = 'test';
  assert.deepEqual(await run(DUE), { Simulated: 1 });
  assert.deepEqual(await run(DUE), { Skipped: 1 });
  assert.equal(sentMessages.length, 0);

  process.env.WHATSAPP_MODE = 'live';
  assert.deepEqual(await run(DUE), { Accepted: 1 });
  assert.equal(sentMessages.length, 1);
});

test('a manual reminder: once per fee and day', options, async () => {
  const { fee } = await addStudentWithFee();
  const { notification } = await sendManualReminder(fee.id, '2026-02-11', NO_WAITING);
  assert.equal(notification.type, 'Manual');
  assert.ok((await sendManualReminder(fee.id, '2026-02-11', NO_WAITING)).skipReason);
  assert.ok((await sendManualReminder(fee.id, '2026-02-12', NO_WAITING)).notification);
  assert.equal(sentMessages.length, 2);
});

// ---------- Problems ----------

test('a refused message is Failed, not retried, and does not stop the others', options, async () => {
  await addStudentWithFee({ mobileNumber: '+919000000001' });
  await addStudentWithFee({ mobileNumber: '+919000000002' });
  answerMessage = (message) => (message.to === '+919000000001' ? refuse(132001)() : accept());

  assert.deepEqual(await run(DUE), { Failed: 1, Accepted: 1 });
  assert.equal(sentMessages.length, 2);
  assert.match((await Notification.findOne({ status: 'Failed' })).error, /Error 132001/);
});

test('a temporary problem is retried 3 times at most', options, async () => {
  await addStudentWithFee();
  answerMessage = refuse(130429);
  assert.deepEqual(await run(DUE), { Failed: 1 });
  assert.equal(sentMessages.length, 4); // the first try and 3 retries

  sentMessages = [];
  await clearTestData();
  await addStudentWithFee();
  answerMessage = () => (sentMessages.length < 3 ? refuse(131016)() : accept());
  assert.deepEqual(await run(DUE), { Accepted: 1 });
  assert.equal(sentMessages.length, 3);
});

test('no retry if the fee was paid while waiting', options, async () => {
  await addStudentWithFee();
  answerMessage = async () => {
    const payment = { amount: 1500, date: DUE, method: 'Cash', requestId: 'late' };
    await FeeDue.updateMany({}, { $push: { payments: payment } });
    return refuse(130429)();
  };
  await run(DUE);
  assert.equal(sentMessages.length, 1);
  assert.match((await Notification.findOne()).error, /already fully paid/);
});

test('a timeout is Unknown and is not sent again', options, async () => {
  await addStudentWithFee();
  answerMessage = () => {
    throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  };
  assert.deepEqual(await run(DUE), { Unknown: 1 });
  answerMessage = accept;
  assert.deepEqual(await run(DUE), { Skipped: 1 });
  assert.equal(sentMessages.length, 1);

  // Later the webhook tells us that the message did arrive
  const { id } = await Notification.findOne();
  const status = { id: 'wamid.late', status: 'delivered', biz_opaque_callback_data: id };
  await sendWebhook({ statuses: [status] });
  assert.equal((await Notification.findOne()).status, 'Delivered');
});

test('the access token is never saved in an error', options, async () => {
  await addStudentWithFee();
  answerMessage = () => {
    throw new Error('Bad header: Bearer fake-token');
  };
  await run(DUE);
  assert.doesNotMatch((await Notification.findOne()).error, /fake-token/);
});

// ---------- Webhook ----------

test('Meta can verify the webhook only with the right token', options, async () => {
  const verify = (token) =>
    realFetch(`${webhookUrl}?hub.mode=subscribe&hub.verify_token=${token}&hub.challenge=12345`);
  const response = await verify('fake-verify-token');
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '12345');
  assert.equal((await verify('wrong')).status, 403);
});

test('a webhook with a wrong or missing signature is refused', options, async () => {
  const { student } = await addStudentWithFee();
  const stop = { messages: [{ from: '919876543210', type: 'text', text: { body: 'STOP' } }] };

  assert.equal(await sendWebhook(stop, 'wrong-secret'), 401);
  const unsigned = await realFetch(webhookUrl, { method: 'POST', body: '{}' });
  assert.equal(unsigned.status, 401);

  // Without an app secret, everything is refused
  process.env.WHATSAPP_APP_SECRET = 'replace_me';
  assert.equal(await sendWebhook(stop, ''), 401);
  assert.equal(await sendWebhook(stop, 'replace_me'), 401);
  process.env.WHATSAPP_APP_SECRET = 'fake-secret';

  assert.equal((await Student.findById(student.id)).whatsappConsent, true);
});

test('a status moves forward, never backwards', options, async () => {
  await addStudentWithFee();
  await run(DUE);
  const update = async (status) => {
    assert.equal(await sendWebhook({ statuses: [{ id: 'wamid.1', status }] }), 200);
    return (await Notification.findOne()).status;
  };

  assert.equal(await update('delivered'), 'Delivered');
  assert.equal(await update('sent'), 'Delivered');
  assert.equal(await update('read'), 'Read');
  assert.equal(await update('delivered'), 'Read');
  assert.equal(await update('failed'), 'Read');
  assert.equal(await update('something-new'), 'Read');
});

test('a STOP reply turns off messages for every student with that number', options, async () => {
  await addStudentWithFee({ name: 'Ravi' });
  await addStudentWithFee({ name: 'Sita' });
  await addStudentWithFee({ name: 'Other', mobileNumber: '+919000000009' });
  const reply = (body) =>
    sendWebhook({ messages: [{ from: '919876543210', type: 'text', text: { body } }] });

  await reply('Please do not stop');
  assert.equal(await Student.countDocuments({ whatsappConsent: true }), 3);

  assert.equal(await reply(' Stop. '), 200);
  const agreed = await Student.find({ whatsappConsent: true });
  assert.deepEqual(agreed.map((student) => student.name), ['Other']);

  assert.deepEqual(await run(DUE), { Skipped: 2, Accepted: 1 });
});
