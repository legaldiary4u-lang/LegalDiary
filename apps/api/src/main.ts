import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { setupApp } from './setup-app.js';

const app = await NestFactory.create(AppModule, { bufferLogs: true });
setupApp(app);
if (process.env.NODE_ENV !== 'production') {
  const doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('Legal Diary API').addBearerAuth().build());
  SwaggerModule.setup('docs', app, doc);
}
await app.listen(app.get(ConfigService).getOrThrow<number>('PORT'));
