import { Body, Controller, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser, NoWorkspace, type AuthUser } from '../auth/decorators.js';
import { ChambersService } from './chambers.service.js';
import { CreateChamberDto } from './dto.js';

@Controller('chambers')
export class ChambersController {
  constructor(private readonly chambers: ChambersService) {}

  @NoWorkspace() @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateChamberDto) { return this.chambers.create(user.id, dto.name); }
}
