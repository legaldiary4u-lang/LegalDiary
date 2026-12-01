import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Remembers which file row created a hearing. Unique within a diary, so two imports running at once
 * cannot both add it. Rows entered by hand have no key and are not constrained.
 */
export class ImportKey1795900000004 implements MigrationInterface {
  name = 'ImportKey1795900000004';

  async up(q: QueryRunner): Promise<void> {
    await q.query('ALTER TABLE `hearing` ADD COLUMN `import_key` varchar(64) NULL');
    await q.query('CREATE UNIQUE INDEX `Hearing_ownerUserId_importKey_key` ON `hearing` (`owner_user_id`, `import_key`)');
    await q.query('CREATE UNIQUE INDEX `Hearing_chamberId_importKey_key` ON `hearing` (`chamber_id`, `import_key`)');
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('DROP INDEX `Hearing_chamberId_importKey_key` ON `hearing`');
    await q.query('DROP INDEX `Hearing_ownerUserId_importKey_key` ON `hearing`');
    await q.query('ALTER TABLE `hearing` DROP COLUMN `import_key`');
  }
}
