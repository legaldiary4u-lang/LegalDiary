import mysql from 'mysql2';
import type { MysqlDataSourceOptions } from 'typeorm/driver/mysql/MysqlDataSourceOptions.js';
import { Init1795900000000 } from './migrations/1795900000000-init.js';
import { UpdatedAtDefault1795900000001 } from './migrations/1795900000001-updated-at-default.js';
import { SnakeCaseNaming1795900000002 } from './migrations/1795900000002-snake-case-naming.js';
import { Chambers1795900000003 } from './migrations/1795900000003-chambers.js';
import { ImportKey1795900000004 } from './migrations/1795900000004-import-key.js';
import { SnakeNamingStrategy } from './naming-strategy.js';

/**
 * Pins every session to UTC. TiDB also runs the part inside the T! comment (MySQL ignores it):
 * - it rejects shared row locks unless they may be upgraded to exclusive ones;
 * - its REPEATABLE READ fixes the view when the transaction starts, so a read made after waiting for a lock
 *   would miss what the other transaction saved. READ COMMITTED sees it.
 */
const SESSION_SETUP = "SET time_zone = '+00:00' /*T! , tidb_enable_shared_lock_promotion = ON, transaction_isolation = 'READ-COMMITTED' */";

/** TypeORM offers no per-connection hook, so wrap the driver to set up each session. */
const utcDriver = {
  ...mysql,
  createPool(options: mysql.PoolOptions) {
    const pool = mysql.createPool(options);
    pool.on('connection', (connection) => connection.query(SESSION_SETUP));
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
    // Hosted databases and the networks in front of them drop connections that sit idle, so close them first.
    maxIdle: 5,
    idleTimeout: 60_000,
  },
};
