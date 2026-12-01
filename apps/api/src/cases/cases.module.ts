import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Case, Hearing, User } from '../database/entities.js';
import { HearingsRepository } from '../hearings/hearings.repository.js';
import { CasesController } from './cases.controller.js';
import { CasesRepository } from './cases.repository.js';
import { CasesService } from './cases.service.js';

@Module({ imports: [TypeOrmModule.forFeature([Case, Hearing, User])], controllers: [CasesController], providers: [CasesService, CasesRepository, HearingsRepository] })
export class CasesModule {}
