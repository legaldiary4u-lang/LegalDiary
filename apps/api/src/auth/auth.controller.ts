import { Body, Controller, Get, HttpCode, Post, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { DataSource } from 'typeorm';
import { User } from '../database/entities.js';
import { AuthService } from './auth.service.js';
import { CurrentUser, NoWorkspace, Public, type AuthUser } from './decorators.js';
import { LoginDto, SignupDto } from './dto.js';
import { OriginGuard } from './origin.guard.js';
import { permissionsFor } from './permissions.js';
import { RefreshCookie } from './refresh-cookie.js';

type Tokens = Awaited<ReturnType<AuthService['login']>>;

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly db: DataSource, private readonly cookie: RefreshCookie) {}

  @Public() @UseGuards(OriginGuard) @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('signup')
  async signup(@Body() dto: SignupDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.signup(dto.name, dto.email, dto.password));
  }

  @Public() @UseGuards(OriginGuard) @Throttle({ default: { limit: 10, ttl: 60_000 } }) @HttpCode(200)
  @Post('login')
  async login(@Body() dto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.respond(res, await this.auth.login(dto.email, dto.password));
  }

  @Public() @UseGuards(OriginGuard) @Throttle({ default: { limit: 30, ttl: 60_000 } }) @HttpCode(200)
  @Post('refresh')
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = this.cookie.read(req);
    if (!token) throw new UnauthorizedException('Invalid refresh token');
    // A failure leaves the cookie alone: clearing it could erase the one a concurrent request has just set.
    return this.respond(res, await this.auth.refresh(token));
  }

  @Public() @UseGuards(OriginGuard) @HttpCode(204)
  @Post('logout')
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = this.cookie.read(req);
    if (token) await this.auth.logout(token);
    this.cookie.clear(res);
  }

  /** The refresh token leaves the API only in the cookie, never in a response body. */
  private respond(res: Response, { accessToken, refreshToken }: Tokens) {
    this.cookie.set(res, refreshToken);
    return { accessToken };
  }

  @NoWorkspace()
  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const { memberships, ...profile } = await this.db.getRepository(User).findOneOrFail({
      where: { id: user.id },
      relations: { memberships: { chamber: true } },
      // Never select passwordHash here.
      select: { id: true, name: true, email: true, subscriptionTier: true, aiUsageCount: true,
        memberships: { chamberId: true, userId: true, role: true, chamber: { id: true, name: true } } },
    });
    return {
      ...profile,
      // The web app offers actions from these lists, so the role matrix stays in the API.
      personalPermissions: permissionsFor(null),
      memberships: memberships
        .map(({ chamberId, role, chamber }) => ({ chamberId, chamberName: chamber.name, role, permissions: permissionsFor(role) }))
        .sort((a, b) => a.chamberName.localeCompare(b.chamberName)),
    };
  }
}
