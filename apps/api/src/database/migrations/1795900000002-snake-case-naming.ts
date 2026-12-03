import type { MigrationInterface, QueryRunner } from 'typeorm';
import { isTiDB } from '../tidb.js';

/** [old table, new table, [old column, new column][]] */
const TABLES: [string, string, [string, string][]][] = [
  ['User', 'user', [
    ['passwordHash', 'password_hash'], ['subscriptionTier', 'subscription_tier'], ['aiUsageCount', 'ai_usage_count'],
    ['createdAt', 'created_at'], ['updatedAt', 'updated_at'],
  ]],
  ['RefreshToken', 'refresh_token', [
    ['userId', 'user_id'], ['familyId', 'family_id'], ['tokenHash', 'token_hash'], ['expiresAt', 'expires_at'],
    ['revokedAt', 'revoked_at'], ['replacedBy', 'replaced_by'], ['createdAt', 'created_at'],
  ]],
  ['Chamber', 'chamber', [['adminUserId', 'admin_user_id'], ['createdAt', 'created_at']]],
  ['ChamberMember', 'chamber_member', [['chamberId', 'chamber_id'], ['userId', 'user_id'], ['joinedAt', 'created_at']]],
  ['Case', 'case', [
    ['workspaceType', 'workspace_type'], ['ownerUserId', 'owner_user_id'], ['chamberId', 'chamber_id'],
    ['caseNumber', 'case_number'], ['createdById', 'created_by_id'], ['createdAt', 'created_at'], ['updatedAt', 'updated_at'],
  ]],
  ['Hearing', 'hearing', [
    ['caseId', 'case_id'], ['workspaceType', 'workspace_type'], ['ownerUserId', 'owner_user_id'], ['chamberId', 'chamber_id'],
    ['assignedLawyerId', 'assigned_lawyer_id'], ['createdById', 'created_by_id'], ['updatedById', 'updated_by_id'],
    ['createdAt', 'created_at'], ['updatedAt', 'updated_at'],
  ]],
  ['AuditLog', 'audit_log', [
    ['entityId', 'entity_id'], ['hearingId', 'hearing_id'], ['userId', 'user_id'], ['chamberId', 'chamber_id'],
    ['ownerUserId', 'owner_user_id'], ['createdAt', 'created_at'],
  ]],
];

/** Tables that had no updatedAt column before this migration. */
const NEW_UPDATED_AT = ['refresh_token', 'chamber', 'chamber_member', 'audit_log'];

/** MySQL cannot rename a column used by a CHECK, so these are dropped and recreated around the rename. */
const workspaceCheck = (type: string, owner: string, chamber: string) =>
  `(\`${type}\` = 'PERSONAL' AND \`${owner}\` IS NOT NULL AND \`${chamber}\` IS NULL) OR
  (\`${type}\` = 'CHAMBER' AND \`${chamber}\` IS NOT NULL AND \`${owner}\` IS NULL)`;
const OLD_WORKSPACE = workspaceCheck('workspaceType', 'ownerUserId', 'chamberId');
const NEW_WORKSPACE = workspaceCheck('workspace_type', 'owner_user_id', 'chamber_id');

/** Keyed by new table name: [constraint, old expression, new expression] */
const CHECKS: Record<string, [string, string, string]> = {
  user: ['user_usage_chk', '`aiUsageCount` >= 0', '`ai_usage_count` >= 0'],
  case: ['case_workspace_chk', OLD_WORKSPACE, NEW_WORKSPACE],
  hearing: ['hearing_workspace_chk', OLD_WORKSPACE, NEW_WORKSPACE],
};

/**
 * Each table goes through a temporary name, because a change of letter case only (User -> user) can fail
 * on a case-insensitive server. MySQL does it all in one atomic statement. TiDB reports success for that
 * statement but corrupts its table list, so there every rename runs on its own.
 */
async function renameTables(q: QueryRunner, pairs: [string, string][]) {
  const moves = pairs.flatMap(([from, to]) => [`\`${from}\` TO \`${to}_renaming\``, `\`${to}_renaming\` TO \`${to}\``]);
  for (const move of (await isTiDB(q)) ? moves : [moves.join(', ')]) await q.query(`RENAME TABLE ${move}`);
}

/**
 * The CHECK is dropped and recreated in separate statements: MySQL rejects doing it in the same
 * statement that renames a foreign key column. DDL is not transactional, so back up before running.
 */
async function renameColumns(q: QueryRunner, table: string, columns: [string, string][], check?: [string, string]) {
  if (check) await q.query(`ALTER TABLE \`${table}\` DROP CHECK ${check[0]}`);
  const renames = columns.map(([from, to]) => `RENAME COLUMN \`${from}\` TO \`${to}\``);
  await q.query(`ALTER TABLE \`${table}\` ${renames.join(', ')}`);
  if (check) await q.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT ${check[0]} CHECK (${check[1]})`);
}

/** snake_case table and column names, and updated_at on every table. Data is renamed in place. */
export class SnakeCaseNaming1795900000002 implements MigrationInterface {
  name = 'SnakeCaseNaming1795900000002';

  async up(q: QueryRunner): Promise<void> {
    await renameTables(q, TABLES.map(([from, to]) => [from, to]));
    for (const [, table, columns] of TABLES) {
      const check = CHECKS[table];
      await renameColumns(q, table, columns, check && [check[0], check[2]]);
    }
    for (const table of NEW_UPDATED_AT) {
      await q.query(`ALTER TABLE \`${table}\` ADD COLUMN \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`);
      // Existing audit rows are left alone: they are append-only, and their trigger rejects any update.
      if (table !== 'audit_log') await q.query(`UPDATE \`${table}\` SET \`updated_at\` = \`created_at\``);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    for (const table of NEW_UPDATED_AT) await q.query(`ALTER TABLE \`${table}\` DROP COLUMN \`updated_at\``);
    for (const [, table, columns] of TABLES) {
      const check = CHECKS[table];
      const reversed = columns.map(([from, to]): [string, string] => [to, from]);
      await renameColumns(q, table, reversed, check && [check[0], check[1]]);
    }
    await renameTables(q, TABLES.map(([from, to]) => [to, from]));
  }
}
