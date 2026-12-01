import type { WorkspaceContext } from '../auth/decorators.js';

/** The tenancy condition every Case and Hearing query must include. */
export function workspaceScope(ws: WorkspaceContext) {
  if (ws.type === 'PERSONAL') return { workspaceType: 'PERSONAL' as const, ownerUserId: ws.userId };
  if (!ws.chamberId) throw new Error('Chamber workspace without a chamber id');
  return { workspaceType: 'CHAMBER' as const, chamberId: ws.chamberId };
}
