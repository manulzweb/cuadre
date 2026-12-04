// src/main.ts

import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import {
  configureApp,
  configureSecurity,
  setupSwagger,
} from './app.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();

  const configService = app.get(ConfigService);
  const port = configService.get<number>('port', 3000);

  configureApp(app);
  configureSecurity(app);
  setupSwagger(app);

  await app.listen(port);
  console.log(
    `Riwi Cine Backend (NestJS) running on port ${port} (API: /api/v1 | Docs: /api/docs)`,
  );
}

bootstrap().catch((err) => {
  console.error('Error starting the application:', err);
  process.exit(1);
});
