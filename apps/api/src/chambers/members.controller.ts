import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Query } from '@nestjs/common';
import { RequirePermission, Workspace, type WorkspaceContext } from '../auth/decorators.js';
import { ChangeRoleDto, RemoveMemberQuery } from './dto.js';
import { MembersService } from './members.service.js';

/** The chamber is the one named in X-Workspace, never an id in the URL. */
@Controller('members')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @RequirePermission('member:read') @Get()
  list(@Workspace() ws: WorkspaceContext) { return this.members.list(ws); }

  @RequirePermission('member:manage') @Patch(':userId') @HttpCode(204)
  async changeRole(@Workspace() ws: WorkspaceContext, @Param('userId', ParseUUIDPipe) userId: string, @Body() dto: ChangeRoleDto) {
    await this.members.changeRole(ws, userId, dto.role, dto.reassignTo);
  }

  @RequirePermission('member:manage') @Delete(':userId') @HttpCode(204)
  async remove(@Workspace() ws: WorkspaceContext, @Param('userId', ParseUUIDPipe) userId: string, @Query() q: RemoveMemberQuery) {
    await this.members.remove(ws, userId, q.reassignTo);
  }
}
