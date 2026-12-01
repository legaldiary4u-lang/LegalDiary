import { ForbiddenException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { ChamberMember } from '../database/entities.js';
import type { WorkspaceContext } from './decorators.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Turns "personal" or "chamber:<uuid>" into a workspace, verifying membership against the database.
 * Anything unverifiable is a 403, never a fallback to another workspace.
 */
export async function resolveWorkspace(db: EntityManager, userId: string, value: string): Promise<WorkspaceContext> {
  if (value === 'personal') return { type: 'PERSONAL', userId, chamberId: null, role: null };
  const chamberId = value.startsWith('chamber:') ? value.slice(8) : '';
  if (!UUID.test(chamberId)) throw new ForbiddenException('Missing or invalid X-Workspace header');
  const member = await db.findOneBy(ChamberMember, { chamberId, userId });
  if (!member) throw new ForbiddenException('Not a member of this chamber');
  return { type: 'CHAMBER', userId, chamberId, role: member.role };
}
