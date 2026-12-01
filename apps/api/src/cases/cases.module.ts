import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Case } from '../database/entities.js';
import { CasesController } from './cases.controller.js';
import { CasesRepository } from './cases.repository.js';
import { CasesService } from './cases.service.js';

@Module({ imports: [TypeOrmModule.forFeature([Case])], controllers: [CasesController], providers: [CasesService, CasesRepository] })
export class CasesModule {}
