import type { MigrationInterface, QueryRunner } from 'typeorm';
import { isTiDB } from '../tidb.js';

const statements = [
  `CREATE TABLE \`User\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(191) NOT NULL,
    \`email\` VARCHAR(191) NOT NULL,
    \`passwordHash\` VARCHAR(191) NOT NULL,
    \`subscriptionTier\` ENUM('FREE', 'PREMIUM') NOT NULL DEFAULT 'FREE',
    \`aiUsageCount\` INTEGER NOT NULL DEFAULT 0,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL,

    UNIQUE INDEX \`User_email_key\`(\`email\`),
    PRIMARY KEY (\`id\`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE \`RefreshToken\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`familyId\` VARCHAR(191) NOT NULL,
    \`tokenHash\` VARCHAR(191) NOT NULL,
    \`expiresAt\` DATETIME(3) NOT NULL,
    \`revokedAt\` DATETIME(3) NULL,
    \`replacedBy\` VARCHAR(191) NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX \`RefreshToken_tokenHash_key\`(\`tokenHash\`),
    INDEX \`RefreshToken_userId_idx\`(\`userId\`),
    INDEX \`RefreshToken_familyId_idx\`(\`familyId\`),
    PRIMARY KEY (\`id\`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE \`Chamber\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`name\` VARCHAR(191) NOT NULL,
    \`adminUserId\` VARCHAR(191) NOT NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (\`id\`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE \`ChamberMember\` (
    \`chamberId\` VARCHAR(191) NOT NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`role\` ENUM('PARTNER', 'ASSOCIATE', 'CLERK') NOT NULL,
    \`joinedAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX \`ChamberMember_userId_idx\`(\`userId\`),
    PRIMARY KEY (\`chamberId\`, \`userId\`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE \`Case\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`workspaceType\` ENUM('PERSONAL', 'CHAMBER') NOT NULL,
    \`ownerUserId\` VARCHAR(191) NULL,
    \`chamberId\` VARCHAR(191) NULL,
    \`title\` VARCHAR(191) NOT NULL,
    \`caseNumber\` VARCHAR(191) NULL,
    \`court\` VARCHAR(191) NULL,
    \`createdById\` VARCHAR(191) NOT NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL,

    INDEX \`Case_ownerUserId_idx\`(\`ownerUserId\`),
    INDEX \`Case_chamberId_idx\`(\`chamberId\`),
    PRIMARY KEY (\`id\`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE \`Hearing\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`caseId\` VARCHAR(191) NOT NULL,
    \`workspaceType\` ENUM('PERSONAL', 'CHAMBER') NOT NULL,
    \`ownerUserId\` VARCHAR(191) NULL,
    \`chamberId\` VARCHAR(191) NULL,
    \`assignedLawyerId\` VARCHAR(191) NOT NULL,
    \`date\` DATE NOT NULL,
    \`session\` ENUM('UNSPECIFIED', 'MORNING', 'AFTERNOON') NOT NULL DEFAULT 'UNSPECIFIED',
    \`time\` VARCHAR(191) NULL,
    \`court\` VARCHAR(191) NOT NULL,
    \`courtroom\` VARCHAR(191) NULL,
    \`judge\` VARCHAR(191) NULL,
    \`status\` ENUM('SCHEDULED', 'HEARD', 'ADJOURNED', 'CANCELLED') NOT NULL DEFAULT 'SCHEDULED',
    \`createdById\` VARCHAR(191) NOT NULL,
    \`updatedById\` VARCHAR(191) NOT NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    \`updatedAt\` DATETIME(3) NOT NULL,

    INDEX \`Hearing_ownerUserId_date_idx\`(\`ownerUserId\`, \`date\`),
    INDEX \`Hearing_chamberId_date_idx\`(\`chamberId\`, \`date\`),
    INDEX \`Hearing_assignedLawyerId_date_idx\`(\`assignedLawyerId\`, \`date\`),
    PRIMARY KEY (\`id\`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `CREATE TABLE \`AuditLog\` (
    \`id\` VARCHAR(191) NOT NULL,
    \`entity\` VARCHAR(191) NOT NULL,
    \`entityId\` VARCHAR(191) NOT NULL,
    \`hearingId\` VARCHAR(191) NULL,
    \`userId\` VARCHAR(191) NOT NULL,
    \`chamberId\` VARCHAR(191) NULL,
    \`ownerUserId\` VARCHAR(191) NULL,
    \`action\` ENUM('CREATE', 'UPDATE', 'DELETE', 'REASSIGN') NOT NULL,
    \`before\` JSON NULL,
    \`after\` JSON NULL,
    \`createdAt\` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX \`AuditLog_entity_entityId_idx\`(\`entity\`, \`entityId\`),
    INDEX \`AuditLog_chamberId_createdAt_idx\`(\`chamberId\`, \`createdAt\`),
    INDEX \`AuditLog_hearingId_idx\`(\`hearingId\`),
    PRIMARY KEY (\`id\`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  `ALTER TABLE \`RefreshToken\` ADD CONSTRAINT \`RefreshToken_userId_fkey\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE \`ChamberMember\` ADD CONSTRAINT \`ChamberMember_chamberId_fkey\` FOREIGN KEY (\`chamberId\`) REFERENCES \`Chamber\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE \`ChamberMember\` ADD CONSTRAINT \`ChamberMember_userId_fkey\` FOREIGN KEY (\`userId\`) REFERENCES \`User\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE \`Hearing\` ADD CONSTRAINT \`Hearing_caseId_fkey\` FOREIGN KEY (\`caseId\`) REFERENCES \`Case\`(\`id\`) ON DELETE CASCADE ON UPDATE CASCADE`,
  `ALTER TABLE \`Case\` ADD CONSTRAINT case_workspace_chk CHECK (
  (\`workspaceType\` = 'PERSONAL' AND \`ownerUserId\` IS NOT NULL AND \`chamberId\` IS NULL) OR
  (\`workspaceType\` = 'CHAMBER'  AND \`chamberId\`  IS NOT NULL AND \`ownerUserId\` IS NULL))`,
  `ALTER TABLE \`Hearing\` ADD CONSTRAINT hearing_workspace_chk CHECK (
  (\`workspaceType\` = 'PERSONAL' AND \`ownerUserId\` IS NOT NULL AND \`chamberId\` IS NULL) OR
  (\`workspaceType\` = 'CHAMBER'  AND \`chamberId\`  IS NOT NULL AND \`ownerUserId\` IS NULL))`,
  `ALTER TABLE \`Hearing\` ADD CONSTRAINT hearing_time_chk CHECK (\`time\` IS NULL OR \`time\` REGEXP '^([01][0-9]|2[0-3]):[0-5][0-9]$')`,
  `ALTER TABLE \`User\` ADD CONSTRAINT user_usage_chk CHECK (\`aiUsageCount\` >= 0)`,
  `CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON \`AuditLog\`
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AuditLog is append-only'`,
  `CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON \`AuditLog\`
  FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AuditLog is append-only'`,
];

/** TiDB accepts CHECK constraints but silently ignores them unless this is on. */
async function requireCheckConstraints(q: QueryRunner) {
  const [{ enabled }]: { enabled: unknown }[] = await q.query('SELECT @@global.tidb_enable_check_constraint AS enabled');
  if (Number(enabled) !== 1) throw new Error('Run SET GLOBAL tidb_enable_check_constraint = ON, then migrate again');
}

export class Init1795900000000 implements MigrationInterface {
  name = 'Init1795900000000';

  async up(q: QueryRunner): Promise<void> {
    // Databases created by the earlier Prisma migration already have this exact schema. The check looks for
    // the object created last, so a half-applied schema fails loudly instead of being skipped.
    const done: unknown[] = await q.query(
      "SELECT 1 FROM information_schema.triggers WHERE trigger_schema = DATABASE() AND trigger_name = 'audit_log_no_delete'",
    );
    if (done.length) return;
    const tidb = await isTiDB(q);
    if (tidb) await requireCheckConstraints(q);
    for (const statement of statements) {
      // TiDB has no triggers: there, only the app user's grants keep the audit log append-only.
      if (tidb && statement.startsWith('CREATE TRIGGER')) continue;
      await q.query(statement);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    for (const table of ['AuditLog', 'Hearing', 'Case', 'ChamberMember', 'Chamber', 'RefreshToken', 'User']) {
      await q.query(`DROP TABLE IF EXISTS \`${table}\``);
    }
  }
}
