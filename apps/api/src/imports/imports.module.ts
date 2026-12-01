import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CasesRepository } from '../cases/cases.repository.js';
import { MembersRepository } from '../chambers/members.repository.js';
import { ConflictsModule } from '../conflicts/conflicts.module.js';
import { Case, ChamberMember, Hearing, User } from '../database/entities.js';
import { HearingsModule } from '../hearings/hearings.module.js';
import { HearingsRepository } from '../hearings/hearings.repository.js';
import { ImportsController } from './imports.controller.js';
import { ImportsService } from './imports.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Case, ChamberMember, Hearing, User]), ConflictsModule, HearingsModule],
  controllers: [ImportsController],
  providers: [ImportsService, CasesRepository, HearingsRepository, MembersRepository],
})
export class ImportsModule {}
