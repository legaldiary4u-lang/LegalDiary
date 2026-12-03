import { Body, Controller, HttpCode, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, NoWorkspace, RequirePermission, Workspace, type AuthUser, type WorkspaceContext } from '../auth/decorators.js';
import { ChambersService } from './chambers.service.js';
import { CreateChamberDto, RenameChamberDto } from './dto.js';

@Controller('chambers')
export class ChambersController {
  constructor(private readonly chambers: ChambersService) {}

  @NoWorkspace() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateChamberDto) { return this.chambers.create(user.id, dto.name); }

  /** The chamber is the one named in X-Workspace, never an id in the URL. */
  @RequirePermission('chamber:update') @Patch('current') @HttpCode(204)
  async rename(@Workspace() ws: WorkspaceContext, @Body() dto: RenameChamberDto) { await this.chambers.rename(ws, dto.name); }
}
