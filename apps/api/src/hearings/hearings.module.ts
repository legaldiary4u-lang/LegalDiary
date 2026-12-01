import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Hearing } from '../database/entities.js';
import { CasesRepository } from '../cases/cases.repository.js';
import { HearingsController } from './hearings.controller.js';
import { HearingsRepository } from './hearings.repository.js';
import { HearingsService } from './hearings.service.js';

@Module({ imports: [TypeOrmModule.forFeature([Hearing])], controllers: [HearingsController], providers: [HearingsService, HearingsRepository, CasesRepository] })
export class HearingsModule {}
