import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { RequirePermission, Workspace, type WorkspaceContext } from '../auth/decorators.js';
import { CalendarQuery, CreateHearingDto, DuplicateHearingDto, ListHearingsQuery, UpdateHearingDto } from './dto.js';
import { DuplicateService } from './duplicate.service.js';
import { HearingsService } from './hearings.service.js';

@Controller('hearings')
export class HearingsController {
  constructor(private readonly hearings: HearingsService, private readonly duplicates: DuplicateService) {}

  @RequirePermission('hearing:read') @Get()
  list(@Workspace() ws: WorkspaceContext, @Query() q: ListHearingsQuery) { return this.hearings.list(ws, q); }

  // Declared before :id so "calendar" is not parsed as an id.
  @RequirePermission('hearing:read') @Get('calendar')
  calendar(@Workspace() ws: WorkspaceContext, @Query() q: CalendarQuery) { return this.hearings.calendar(ws, q.month); }

  @RequirePermission('hearing:read') @Get(':id')
  get(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string) { return this.hearings.get(ws, id); }

  @RequirePermission('hearing:create') @Post()
  create(@Workspace() ws: WorkspaceContext, @Body() dto: CreateHearingDto) { return this.hearings.create(ws, dto); }

  // The permission applies to the source workspace; the target is checked by the service.
  @RequirePermission('hearing:duplicate') @Post(':id/duplicate')
  duplicate(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DuplicateHearingDto) {
    return this.duplicates.duplicate(ws, id, dto);
  }

  @RequirePermission('hearing:update') @Patch(':id')
  update(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHearingDto) {
    return this.hearings.update(ws, id, dto);
  }

  @RequirePermission('hearing:delete') @Delete(':id') @HttpCode(204)
  remove(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string) { return this.hearings.remove(ws, id); }
}
