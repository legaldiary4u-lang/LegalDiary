import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';

export const REFRESH_COOKIE = 'diary_refresh';

/** The only place that reads or writes the refresh token cookie. */
@Injectable()
export class RefreshCookie {
  constructor(private readonly config: ConfigService) {}

  read(req: Request): string | undefined {
    const value: unknown = req.cookies?.[REFRESH_COOKIE];
    // cookie-parser can turn a crafted value into an object.
    return typeof value === 'string' && value.length > 0 && value.length <= 200 ? value : undefined;
  }

  set(res: Response, token: string) {
    const maxAge = this.config.getOrThrow<number>('JWT_REFRESH_TTL_DAYS') * 86_400_000;
    res.cookie(REFRESH_COOKIE, token, { ...this.options(), maxAge });
  }

  clear(res: Response) {
    res.clearCookie(REFRESH_COOKIE, this.options());
  }

  /** Host-only, unreadable to scripts, and sent only to the auth routes on same-site requests. */
  private options(): CookieOptions {
    return {
      httpOnly: true,
      sameSite: 'strict',
      path: this.config.getOrThrow<string>('AUTH_COOKIE_PATH'),
      // Local development runs on plain http.
      secure: this.config.getOrThrow<string>('NODE_ENV') === 'production',
    };
  }
}
