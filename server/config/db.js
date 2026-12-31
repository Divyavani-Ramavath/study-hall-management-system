// Connects to MongoDB using MONGODB_URI from server/.env
// Optional: DB_NAME chooses another database on the same server. It is used to try the
// app with made-up data (see the README), so it is normally not set.
import mongoose from 'mongoose';

async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.error('\nDATABASE ERROR: MONGODB_URI is missing.');
    console.error('Copy server/.env.example to server/.env and add your connection string.\n');
    return;
  }

  // Report problems that happen after we have connected
  mongoose.connection.on('disconnected', () => console.error('MongoDB disconnected'));

  try {
    // Give up after 10 seconds instead of the default 30
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 10000,
      ...(process.env.DB_NAME && { dbName: process.env.DB_NAME }),
    });
    console.log(`MongoDB connected (database: ${mongoose.connection.name})`);
  } catch (error) {
    // We never print the URI itself, because it contains the password
    console.error('\nDATABASE ERROR: could not connect to MongoDB.');
    console.error(`Reason: ${error.message}`);
    console.error('Check: 1) username and password in server/.env');
    console.error('       2) your IP address is allowed in Atlas (Network Access)');
    console.error('       3) your internet connection');
    console.error('Then try again. If the app is running, stop it (Ctrl+C) and start it again.\n');
  }
}

export default connectDB;
