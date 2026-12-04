// src/main.ts

import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import {
  configureApp,
  configureBodyParsing,
  configureObservability,
  configureSecurity,
  setupSwagger,
} from './app.setup.js';
import { JsonLogger } from './common/observability/json-logger.js';

async function bootstrap() {
  const logger = new JsonLogger();
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    logger,
  });
  app.enableShutdownHooks();

  const configService = app.get(ConfigService);
  const port = configService.get<number>('port', 3000);

  configureObservability(app);
  configureSecurity(app);
  configureBodyParsing(app);
  configureApp(app);
  setupSwagger(app);

  const server = app.getHttpServer();
  server.requestTimeout = configService.get<number>(
    'http.requestTimeoutMs',
    30_000,
  );
  server.headersTimeout = configService.get<number>(
    'http.headersTimeoutMs',
    15_000,
  );
  server.keepAliveTimeout = configService.get<number>(
    'http.keepAliveTimeoutMs',
    5_000,
  );

  await app.listen(port);
  logger.log(`Cuadre POS API running on port ${port} (API: /api/v1)`);
}

bootstrap().catch((err) => {
  new JsonLogger().fatal(err, 'Bootstrap');
  process.exit(1);
});
