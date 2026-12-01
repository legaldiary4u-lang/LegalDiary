import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChamberMember, Hearing, User } from '../database/entities.js';
import { HearingsModule } from '../hearings/hearings.module.js';
import { HearingsRepository } from '../hearings/hearings.repository.js';
import { ConflictsController } from './conflicts.controller.js';
import { ConflictsService } from './conflicts.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ChamberMember, Hearing, User]), HearingsModule],
  controllers: [ConflictsController],
  providers: [ConflictsService, HearingsRepository],
  exports: [ConflictsService],
})
export class ConflictsModule {}
