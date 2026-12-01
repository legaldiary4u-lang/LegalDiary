// Entry point for the TypeORM CLI (`npm run migration:*`). The app configures TypeORM in app.module.ts.
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { getDbConnectionOptions } from './connection-options.js';
import { ENTITIES } from './entities.js';
import { baseDatabaseOptions } from './options.js';

const { host, port } = await getDbConnectionOptions();

export default new DataSource({
  ...baseDatabaseOptions,
  host,
  port,
  username: process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  entities: ENTITIES,
});
