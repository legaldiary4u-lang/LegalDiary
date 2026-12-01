import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Chamber, ChamberInvite, ChamberMember, User } from '../database/entities.js';
import { HearingsModule } from '../hearings/hearings.module.js';
import { ChambersController } from './chambers.controller.js';
import { ChambersService } from './chambers.service.js';
import { InvitesController } from './invites.controller.js';
import { InvitesRepository } from './invites.repository.js';
import { InvitesService } from './invites.service.js';
import { MembersController } from './members.controller.js';
import { MembersRepository } from './members.repository.js';
import { MembersService } from './members.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Chamber, ChamberInvite, ChamberMember, User]), HearingsModule],
  controllers: [ChambersController, MembersController, InvitesController],
  providers: [ChambersService, MembersService, InvitesService, MembersRepository, InvitesRepository],
})
export class ChambersModule {}
