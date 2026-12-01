import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CasesRepository } from '../cases/cases.repository.js';
import { MembersRepository } from '../chambers/members.repository.js';
import { ChamberMember, Hearing, User } from '../database/entities.js';
import { DuplicateService } from './duplicate.service.js';
import { HearingsController } from './hearings.controller.js';
import { HearingsRepository } from './hearings.repository.js';
import { HearingsService } from './hearings.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([ChamberMember, Hearing, User])],
  controllers: [HearingsController],
  providers: [HearingsService, DuplicateService, HearingsRepository, CasesRepository, MembersRepository],
  exports: [HearingsService],
})
export class HearingsModule {}
