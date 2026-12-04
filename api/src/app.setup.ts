// src/app.setup.ts
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AUTH_CHANNEL_HEADER, CSRF_HEADER_NAME } from './common/constants/cookie.constant.js';

const CORS_ALLOWED_HEADERS = [
  'Content-Type',
  'Authorization',
  CSRF_HEADER_NAME,
  AUTH_CHANNEL_HEADER,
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

  const trustProxyHops = env.TRUST_PROXY_HOPS ?? '0';
  if (!/^\d+$/.test(trustProxyHops) || !Number.isSafeInteger(Number(trustProxyHops))) {
    throw new Error('TRUST_PROXY_HOPS debe ser un entero no negativo');
  }
  app.getHttpAdapter().getInstance().set('trust proxy', Number(trustProxyHops));

  // Swagger UI relies on inline scripts/styles, so CSP is relaxed outside production only.
  app.use(helmet(production ? {} : { contentSecurityPolicy: false }));
  app.use(cookieParser());

  const origins = (env.CORS_ORIGINS ?? '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (production && origins.length === 0) {
    throw new Error('CORS_ORIGINS es obligatorio en producción');
  }
  for (const origin of origins) {
    const parsed = URL.parse(origin);
    if (!parsed || !['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== origin) {
      throw new Error('CORS_ORIGINS debe contener orígenes HTTP(S) exactos');
    }
  }

  app.enableCors({
    origin: origins.length ? origins : false,
    credentials: true,
    allowedHeaders: CORS_ALLOWED_HEADERS,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: ['Retry-After'],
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
