import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { ChamberRole } from '../database/enums.js';
import type { Permission } from './permissions.js';

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSION_KEY = 'permission';
export const RequirePermission = (p: Permission) => SetMetadata(PERMISSION_KEY, p);

export const NO_WORKSPACE = 'noWorkspace';
/** Route is authenticated but not workspace-scoped (e.g. /auth/me). */
export const NoWorkspace = () => SetMetadata(NO_WORKSPACE, true);

export interface AuthUser { id: string; email: string }
export interface WorkspaceContext {
  type: 'PERSONAL' | 'CHAMBER';
  userId: string;
  chamberId: string | null;
  role: ChamberRole | null;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser =>
  ctx.switchToHttp().getRequest().user);
export const Workspace = createParamDecorator((_: unknown, ctx: ExecutionContext): WorkspaceContext =>
  ctx.switchToHttp().getRequest().workspace);
