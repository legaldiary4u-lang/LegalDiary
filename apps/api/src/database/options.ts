import mysql from 'mysql2';
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions.js';
import { Init1795900000000 } from './migrations/1795900000000-init.js';
import { UpdatedAtDefault1795900000001 } from './migrations/1795900000001-updated-at-default.js';
import { SnakeCaseNaming1795900000002 } from './migrations/1795900000002-snake-case-naming.js';
import { Chambers1795900000003 } from './migrations/1795900000003-chambers.js';
import { ImportKey1795900000004 } from './migrations/1795900000004-import-key.js';
import { SnakeNamingStrategy } from './naming-strategy.js';

/** TypeORM offers no per-connection hook, so wrap the driver to pin every session to UTC. */
const utcDriver = {
  ...mysql,
  createPool(options: mysql.PoolOptions) {
    const pool = mysql.createPool(options);
    pool.on('connection', (connection) => connection.query("SET time_zone = '+00:00'"));
    return pool;
  },
};

/** Settings shared by the app (app.module.ts) and the migration CLI (data-source.ts). */
export const baseDatabaseOptions: Partial<MysqlDataSourceOptions> & { type: 'mysql' } = {
  type: 'mysql',
  driver: utcDriver,
  timezone: 'Z',
  dateStrings: ['DATE'],
  namingStrategy: new SnakeNamingStrategy(),
  migrations: [Init1795900000000, UpdatedAtDefault1795900000001, SnakeCaseNaming1795900000002, Chambers1795900000003, ImportKey1795900000004],
  // Schema changes only ever happen through reviewed migrations.
  synchronize: false,
  migrationsRun: false,
  // Query logs would contain case details and client names.
  logging: false,
  // A missing tenant id must fail loudly, never silently drop the WHERE condition.
  invalidWhereValuesBehavior: { null: 'throw', undefined: 'throw' },
  extra: {
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000,
  },
};
