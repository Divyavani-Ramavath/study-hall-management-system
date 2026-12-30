// Creates an admin from the terminal: npm run create-admin
// This is the only way to add an admin. There is no sign-up page.
import readline from 'node:readline';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import Admin from '../models/Admin.js';

dotenv.config({ quiet: true });

function stop(message) {
  console.error(`\n${message}`);
  process.exit(1);
}

// Asks one question. With hidden = true, the typed characters are not shown.
function ask(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.on('SIGINT', () => stop('Cancelled.')); // Ctrl+C

    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer);
    });

    // The question is already on screen; from now on, print nothing
    if (hidden) rl._writeToOutput = () => {};
  });
}

const username = (await ask('Username: ')).trim().toLowerCase();
if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
  stop('Username must be 3 to 30 characters: letters, numbers, dot, dash or underscore.');
}

console.log('The password stays invisible while you type.');
const password = await ask('Password (at least 8 characters): ', true);
if (password.length < 8) stop('Password must be at least 8 characters.');
// bcrypt ignores everything after 72 bytes, so do not accept more
if (Buffer.byteLength(password) > 72) stop('Password is too long (72 characters at most).');

const repeated = await ask('Repeat the password: ', true);
if (password !== repeated) stop('The passwords do not match.');

await connectDB();
if (mongoose.connection.readyState !== 1) process.exit(1); // connectDB printed the reason

try {
  await Admin.init(); // make sure the "unique username" rule exists in MongoDB
  const passwordHash = await bcrypt.hash(password, 12);
  await Admin.create({ username, passwordHash });
} catch (error) {
  // 11000 is MongoDB's code for a duplicate value
  if (error.code === 11000) stop(`An admin named "${username}" already exists.`);
  stop(`Could not create the admin: ${error.message}`);
}

console.log(`Admin "${username}" created. You can now log in.`);
process.exit(0);
