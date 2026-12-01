import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { parseOrigins } from '../config/env.js';

/**
 * For routes that set or use the refresh cookie: a browser request must come from an allowed web origin,
 * or from the API's own pages (Swagger). Requests without an Origin header are not from a browser page.
 */
@Injectable()
export class OriginGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const { headers } = ctx.switchToHttp().getRequest<Request>();
    // Browsers set Sec-Fetch-Site themselves; page scripts cannot change it.
    if (headers.origin === undefined || headers['sec-fetch-site'] === 'same-origin') return true;
    if (parseOrigins(this.config.getOrThrow<string>('CORS_ORIGIN')).includes(headers.origin)) return true;
    throw new ForbiddenException('Origin not allowed');
  }
}
