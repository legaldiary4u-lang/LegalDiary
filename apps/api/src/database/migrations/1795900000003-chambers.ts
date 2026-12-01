import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Chamber invites, "last updated by" on cases, and the index for a personal activity list. */
export class Chambers1795900000003 implements MigrationInterface {
  name = 'Chambers1795900000003';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE \`chamber_invite\` (
      \`id\` varchar(191) NOT NULL,
      \`chamber_id\` varchar(191) NOT NULL,
      \`email\` varchar(191) NOT NULL,
      \`role\` enum('PARTNER', 'ASSOCIATE', 'CLERK') NOT NULL,
      \`token_hash\` varchar(191) NOT NULL,
      \`invited_by_id\` varchar(191) NOT NULL,
      \`expires_at\` datetime(3) NOT NULL,
      \`accepted_at\` datetime(3) NULL,
      \`revoked_at\` datetime(3) NULL,
      \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
      \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
      UNIQUE INDEX \`ChamberInvite_tokenHash_key\` (\`token_hash\`),
      INDEX \`ChamberInvite_chamberId_email_idx\` (\`chamber_id\`, \`email\`),
      PRIMARY KEY (\`id\`),
      CONSTRAINT \`ChamberInvite_chamberId_fkey\` FOREIGN KEY (\`chamber_id\`) REFERENCES \`chamber\` (\`id\`) ON DELETE CASCADE ON UPDATE CASCADE
    ) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);

    await q.query('ALTER TABLE `case` ADD COLUMN `updated_by_id` varchar(191) NULL');
    // Whoever last changed the case according to the audit log, else its creator. updated_at is kept as it was.
    await q.query(`UPDATE \`case\` c SET c.\`updated_by_id\` = COALESCE(
      (SELECT a.\`user_id\` FROM \`audit_log\` a WHERE a.\`entity\` = 'Case' AND a.\`entity_id\` = c.\`id\`
        ORDER BY a.\`created_at\` DESC LIMIT 1), c.\`created_by_id\`), c.\`updated_at\` = c.\`updated_at\``);
    await q.query('ALTER TABLE `case` MODIFY `updated_by_id` varchar(191) NOT NULL');

    await q.query('CREATE INDEX `AuditLog_ownerUserId_createdAt_idx` ON `audit_log` (`owner_user_id`, `created_at`)');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP INDEX `AuditLog_ownerUserId_createdAt_idx` ON `audit_log`');
    await q.query('ALTER TABLE `case` DROP COLUMN `updated_by_id`');
    await q.query('DROP TABLE `chamber_invite`');
  }
}
