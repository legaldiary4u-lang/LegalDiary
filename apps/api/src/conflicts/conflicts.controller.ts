import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { RequirePermission, Workspace, type WorkspaceContext } from '../auth/decorators.js';
import { ConflictsService } from './conflicts.service.js';
import { CheckConflictDto, ConflictsQuery } from './dto.js';

@Controller('conflicts')
export class ConflictsController {
  constructor(private readonly conflicts: ConflictsService) {}

  @RequirePermission('hearing:read') @Get()
  list(@Workspace() ws: WorkspaceContext, @Query() q: ConflictsQuery) { return this.conflicts.list(ws, q.from, q.to); }

  // A check says whether a colleague is busy, so it needs the right to book them and is rate limited.
  @RequirePermission('hearing:create') @Throttle({ default: { limit: 120, ttl: 60_000 } }) @HttpCode(200)
  @Post('check')
  check(@Workspace() ws: WorkspaceContext, @Body() dto: CheckConflictDto) { return this.conflicts.check(ws, dto); }
}
