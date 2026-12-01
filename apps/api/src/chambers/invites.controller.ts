import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, NoWorkspace, RequirePermission, Workspace, type AuthUser, type WorkspaceContext } from '../auth/decorators.js';
import { CreateInviteDto, InviteTokenDto } from './dto.js';
import { InvitesService } from './invites.service.js';

const limited = () => Throttle({ default: { limit: 30, ttl: 60_000 } });

@Controller('invites')
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  @RequirePermission('member:manage') @Get()
  list(@Workspace() ws: WorkspaceContext) { return this.invites.list(ws); }

  @RequirePermission('member:manage') @limited() @Post()
  create(@Workspace() ws: WorkspaceContext, @Body() dto: CreateInviteDto) { return this.invites.create(ws, dto.email, dto.role); }

  @RequirePermission('member:manage') @Delete(':id') @HttpCode(204)
  async revoke(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string) { await this.invites.revoke(ws, id); }

  // The two routes for the invited person, who is not a member yet. The token travels in the body, which is never logged.
  @NoWorkspace() @limited() @Post('preview') @HttpCode(200)
  preview(@CurrentUser() user: AuthUser, @Body() dto: InviteTokenDto) { return this.invites.preview(user.id, dto.token); }

  @NoWorkspace() @limited() @Post('accept') @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @Body() dto: InviteTokenDto) { return this.invites.accept(user.id, dto.token); }
}
