// src/app.setup.ts
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { CSRF_HEADER_NAME } from './common/constants/cookie.constant.js';

const CORS_ALLOWED_HEADERS = [
  'Content-Type',
  'Authorization',
  'X-CSRF-Token',
  'x-csrf-token',
];

/** Shared HTTP configuration used by main.ts and the e2e tests. */
export function configureApp(app: INestApplication) {
  app.setGlobalPrefix('api', {
    exclude: ['health', 'health/(.*)'],
  });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
}

/** Security middleware: helmet, cookies and CORS. */
export function configureSecurity(
  app: INestApplication,
  env: NodeJS.ProcessEnv = process.env,
) {
  const production = env.NODE_ENV === 'production';

  // Swagger UI relies on inline scripts/styles, so CSP is relaxed outside production only.
  app.use(helmet(production ? {} : { contentSecurityPolicy: false }));
  app.use(cookieParser());

  const origins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.enableCors({
    origin: origins.length ? origins : true,
    credentials: true,
    allowedHeaders: CORS_ALLOWED_HEADERS,
  });
}

/**
 * Mounts Swagger UI at /api/docs; skipped in production.
 * @returns whether Swagger was enabled.
 */
export function setupSwagger(
  app: INestApplication,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  if (env.NODE_ENV === 'production') return false;
  const config = new DocumentBuilder()
    .setTitle('Riwi Cine API')
    .setDescription(
      'API REST para la plataforma Multicine: cartelera, funciones, salas, reservas concurrentes, carrito y órdenes.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey(
      { type: 'apiKey', name: CSRF_HEADER_NAME, in: 'header' },
      'CSRF-Token',
    )
    .build();
  SwaggerModule.setup(
    'api/docs',
    app,
    SwaggerModule.createDocument(app, config),
    {
      customSiteTitle: 'Riwi Cine API Docs',
    },
  );
  return true;
}
