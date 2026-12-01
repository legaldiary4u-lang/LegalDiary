import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DataSource, IsNull } from 'typeorm';
import { RefreshToken, User } from '../database/entities.js';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DataSource,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async signup(name: string, email: string, password: string) {
    email = email.toLowerCase();
    const users = this.db.getRepository(User);
    if (await users.existsBy({ email })) throw new ConflictException('Email already registered');
    const user = await users.save(users.create({ name, email, passwordHash: await argon2.hash(password) }));
    return this.issue(user.id, user.email, randomUUID());
  }

  async login(email: string, password: string) {
    const user = await this.db.getRepository(User).findOneBy({ email: email.toLowerCase() });
    // Same error for unknown email and wrong password.
    if (!user || !(await argon2.verify(user.passwordHash, password))) throw new UnauthorizedException('Invalid credentials');
    return this.issue(user.id, user.email, randomUUID());
  }

  async refresh(token: string) {
    const row = await this.db.getRepository(RefreshToken).findOne({ where: { tokenHash: sha256(token) }, relations: { user: true } });
    if (!row) throw new UnauthorizedException('Invalid refresh token');
    if (row.revokedAt || row.expiresAt < new Date()) {
      // Reuse of a rotated/revoked token: kill the whole family.
      if (row.revokedAt) await this.revokeFamily(row.familyId);
      throw new UnauthorizedException('Invalid refresh token');
    }
    // Atomic claim so two concurrent refreshes cannot both succeed.
    const claimed = await this.db.getRepository(RefreshToken).update({ id: row.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    if (claimed.affected !== 1) throw new UnauthorizedException('Invalid refresh token');
    return this.issue(row.user.id, row.user.email, row.familyId);
  }

  async logout(token: string) {
    const row = await this.db.getRepository(RefreshToken).findOneBy({ tokenHash: sha256(token) });
    if (row) await this.revokeFamily(row.familyId);
  }

  private revokeFamily(familyId: string) {
    return this.db.getRepository(RefreshToken).update({ familyId, revokedAt: IsNull() }, { revokedAt: new Date() });
  }

  private async issue(userId: string, email: string, familyId: string) {
    const accessToken = await this.jwt.signAsync({ sub: userId, email });
    const refreshToken = randomBytes(48).toString('base64url');
    const days = this.config.getOrThrow<number>('JWT_REFRESH_TTL_DAYS');
    const tokens = this.db.getRepository(RefreshToken);
    await tokens.save(tokens.create({ userId, familyId, tokenHash: sha256(refreshToken), expiresAt: new Date(Date.now() + days * 86_400_000) }));
    return { accessToken, refreshToken };
  }
}
