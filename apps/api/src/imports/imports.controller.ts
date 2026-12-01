import { BadRequestException, Body, Controller, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import type {} from 'multer';
import { CurrentUser, RequirePermission, Workspace, type AuthUser, type WorkspaceContext } from '../auth/decorators.js';
import { CommitImportDto, ImportOptionsDto } from './dto.js';
import { ImportsService } from './imports.service.js';
import { MAX_FILE_BYTES } from './parse.js';

/** One file, kept in memory only. Guards run first, so nothing is read for a request that is refused. */
const Upload = () => UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 5, fieldSize: 10_000 } }));
/** Reading a file is the most expensive thing a request can ask for. */
const Limited = () => Throttle({ default: { limit: 30, ttl: 60_000 } });

function contents(file: Express.Multer.File | undefined): Buffer {
  if (!file) throw new BadRequestException('Attach a file');
  return file.buffer;
}

@Controller('imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @RequirePermission('import:run') @Limited() @Upload() @HttpCode(200) @Post('inspect')
  inspect(@UploadedFile() file?: Express.Multer.File) { return this.imports.inspect(contents(file)); }

  @RequirePermission('import:run') @Limited() @Upload() @HttpCode(200) @Post('dry-run')
  dryRun(@Workspace() ws: WorkspaceContext, @CurrentUser() user: AuthUser, @Body() dto: ImportOptionsDto, @UploadedFile() file?: Express.Multer.File) {
    return this.imports.dryRun(ws, user, contents(file), dto);
  }

  @RequirePermission('import:run') @Limited() @Upload() @HttpCode(200) @Post('commit')
  commit(@Workspace() ws: WorkspaceContext, @CurrentUser() user: AuthUser, @Body() dto: CommitImportDto, @UploadedFile() file?: Express.Multer.File) {
    return this.imports.commit(ws, user, contents(file), dto);
  }
}
