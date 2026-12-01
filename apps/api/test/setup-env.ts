import 'dotenv/config';
// e2e must never touch the dev database.
process.env.NODE_ENV = 'test';
process.env.THROTTLE_LIMIT = '10000';
if (!process.env.TEST_DB_NAME) throw new Error('TEST_DB_NAME is required for e2e');
process.env.DB_NAME = process.env.TEST_DB_NAME;
