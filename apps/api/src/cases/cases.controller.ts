import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { RequirePermission, Workspace, type WorkspaceContext } from '../auth/decorators.js';
import { CasesService } from './cases.service.js';
import { CreateCaseDto, UpdateCaseDto } from './dto.js';

@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @RequirePermission('case:read') @Get()
  list(@Workspace() ws: WorkspaceContext, @Query('q') q?: string) { return this.cases.list(ws, q?.slice(0, 100)); }

  @RequirePermission('case:read') @Get(':id')
  get(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string) { return this.cases.get(ws, id); }

  @RequirePermission('case:create') @Post()
  create(@Workspace() ws: WorkspaceContext, @Body() dto: CreateCaseDto) { return this.cases.create(ws, dto); }

  @RequirePermission('case:update') @Patch(':id')
  update(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateCaseDto) {
    return this.cases.update(ws, id, dto);
  }

  @RequirePermission('case:delete') @Delete(':id') @HttpCode(204)
  remove(@Workspace() ws: WorkspaceContext, @Param('id', ParseUUIDPipe) id: string) { return this.cases.remove(ws, id); }
}
