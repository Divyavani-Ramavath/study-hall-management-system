// The database for the automated tests: the same server as in server/.env, but a separate
// database called "study_hall_test". Your real data is never touched.
import dotenv from 'dotenv';

dotenv.config({ quiet: true });

export const TEST_DATABASE = 'study_hall_test';

// The address from .env.example is not a real one, so it counts as missing
const isRealAddress = !process.env.MONGODB_URI?.includes('USERNAME:PASSWORD@CLUSTER');
export const uri = isRealAddress ? process.env.MONGODB_URI : undefined;

// Without a database, the tests that need one are skipped instead of failing
export const options = { skip: uri ? false : 'MONGODB_URI is not set in server/.env' };
