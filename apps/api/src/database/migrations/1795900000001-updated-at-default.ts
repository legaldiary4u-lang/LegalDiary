import type { MigrationInterface, QueryRunner } from 'typeorm';

const COLUMN = '`updatedAt` datetime(3) NOT NULL';

/** TypeORM leaves updatedAt to the database, so the column needs a default. */
export class UpdatedAtDefault1795900000001 implements MigrationInterface {
  name = 'UpdatedAtDefault1795900000001';

  async up(q: QueryRunner): Promise<void> {
    for (const table of ['User', 'Case', 'Hearing']) {
      await q.query(`ALTER TABLE \`${table}\` MODIFY ${COLUMN} DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3)`);
    }
  }

  async down(q: QueryRunner): Promise<void> {
    for (const table of ['User', 'Case', 'Hearing']) await q.query(`ALTER TABLE \`${table}\` MODIFY ${COLUMN}`);
  }
}
