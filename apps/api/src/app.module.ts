import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggerModule } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/all-exceptions.filter.js';
import { loggerConfig } from './common/logger.config.js';
import { validateEnv } from './config/env.js';
import { AuditModule } from './audit/audit.module.js';
import {
  JwtAuthGuard,
  PermissionsGuard,
  WorkspaceGuard,
} from './auth/guards.js';
import { AuthModule } from './auth/auth.module.js';
import { CasesModule } from './cases/cases.module.js';
import { ChambersModule } from './chambers/chambers.module.js';
import { ConflictsModule } from './conflicts/conflicts.module.js';
import { HearingsModule } from './hearings/hearings.module.js';
import { ImportsModule } from './imports/imports.module.js';
import { HealthController } from './health/health.controller.js';
import { connectWithRetry } from './database/connect.js';
import { getDbConnectionOptions } from './database/connection-options.js';
import { baseDatabaseOptions } from './database/options.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    LoggerModule.forRoot(loggerConfig(process.env.NODE_ENV)),
    ThrottlerModule.forRoot([
      { ttl: 60_000, limit: Number(process.env.THROTTLE_LIMIT ?? 100) },
    ]),
    TypeOrmModule.forRootAsync({
      useFactory: async () => {
        const { host, port } = await getDbConnectionOptions();
        return {
          ...baseDatabaseOptions, // type, timezone, synchronize, keep-alive and safety settings
          host,
          port,
          username: process.env.DB_USERNAME,
          password: process.env.DB_PASSWORD,
          database: process.env.DB_NAME,
          autoLoadEntities: true,
          // Outside production, create or update tables on startup by running pending migrations.
          // Production runs them separately, because its app user must not be able to alter the schema.
          migrationsRun: process.env.NODE_ENV !== 'production',
          // Retrying is handled by connectWithRetry.
          toRetry: () => false,
        };
      },
      dataSourceFactory: (options) => connectWithRetry(options!),
    }),
    AuditModule,
    AuthModule,
    CasesModule,
    HearingsModule,
    ChambersModule,
    ConflictsModule,
    ImportsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    // Order matters: throttle -> authenticate -> resolve workspace -> check permission.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: WorkspaceGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
