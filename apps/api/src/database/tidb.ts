import type { QueryRunner } from 'typeorm';

/** The hosted database is TiDB, which speaks MySQL but differs in a few places that migrations must handle. */
export async function isTiDB(q: QueryRunner): Promise<boolean> {
  const [{ version }]: { version: string }[] = await q.query('SELECT VERSION() AS version');
  return version.includes('TiDB');
}
