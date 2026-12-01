import { In, type EntityManager } from 'typeorm';
import { User } from '../database/entities.js';

export interface UserName { id: string; name: string }

/**
 * Display names for ids found on rows the caller may already see. Only id and name are ever selected.
 * A removed chamber member keeps their account, so history still shows who they were.
 */
export async function userNames(db: EntityManager, ids: Iterable<string>): Promise<Map<string, UserName>> {
  const unique = [...new Set(ids)];
  if (!unique.length) return new Map();
  const users = await db.find(User, { where: { id: In(unique) }, select: { id: true, name: true } });
  return new Map(users.map(({ id, name }) => [id, { id, name }]));
}
