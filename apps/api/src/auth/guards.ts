import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { DataSource } from 'typeorm';
import { ChamberMember } from '../database/entities.js';
import { IS_PUBLIC, NO_WORKSPACE, PERMISSION_KEY, WorkspaceContext, type AuthUser } from './decorators.js';
import { can, type Permission } from './permissions.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }
  canActivate(ctx: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) return true;
    return super.canActivate(ctx);
  }
}

/**
 * Resolves the X-Workspace header ("personal" | "chamber:<uuid>") and verifies membership
 * against the database. Anything unverifiable is a 403 — never a fallback to another workspace.
 */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly db: DataSource) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;
    if (this.reflector.getAllAndOverride<boolean>(NO_WORKSPACE, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const user: AuthUser = req.user;
    const header = String(req.headers['x-workspace'] ?? '').trim();

    let workspace: WorkspaceContext;
    if (header === 'personal') {
      workspace = { type: 'PERSONAL', userId: user.id, chamberId: null, role: null };
    } else if (header.startsWith('chamber:') && UUID.test(header.slice(8))) {
      const chamberId = header.slice(8);
      const member = await this.db.getRepository(ChamberMember).findOneBy({ chamberId, userId: user.id });
      if (!member) throw new ForbiddenException('Not a member of this chamber');
      workspace = { type: 'CHAMBER', userId: user.id, chamberId, role: member.role };
    } else {
      throw new ForbiddenException('Missing or invalid X-Workspace header');
    }
    req.workspace = workspace;
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<Permission>(PERMISSION_KEY, [ctx.getHandler(), ctx.getClass()]);
    if (!required) return true;
    const ws: WorkspaceContext | undefined = ctx.switchToHttp().getRequest().workspace;
    if (!ws || !can(ws.role, required)) throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
