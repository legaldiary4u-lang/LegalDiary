import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { parseOrigins } from './config/env.js';

/** Shared by main.ts and e2e tests so tests exercise the real pipeline. */
export function setupApp(app: INestApplication) {
  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({ origin: parseOrigins(app.get(ConfigService).getOrThrow<string>('CORS_ORIGIN')), credentials: true, allowedHeaders: ['Content-Type', 'Authorization', 'X-Workspace'] });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
}
