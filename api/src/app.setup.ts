// src/app.setup.ts
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import {
  AUTH_CHANNEL_HEADER,
  CSRF_HEADER_NAME,
} from './common/constants/cookie.constant.js';
import { observeRequest } from './common/observability/request-observability.middleware.js';

const CORS_ALLOWED_HEADERS = [
  'Content-Type',
  'Authorization',
  CSRF_HEADER_NAME,
  AUTH_CHANNEL_HEADER,
  'x-request-id',
];

const parsePositiveInt = (
  value: string | undefined,
  fallback: number,
): number => {
  const parsed = Number(value ?? fallback);
  if (!Number.isSafeInteger(parsed) || parsed < 1)
    throw new Error('Configuración numérica HTTP inválida');
  return parsed;
};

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

/** Installs correlation IDs before any middleware that can terminate a request. */
export function configureObservability(app: INestApplication): void {
  app.use(observeRequest);
}

/** Route-aware parsers. Webhook signatures receive a Buffer; normal APIs receive JSON. */
export function configureBodyParsing(
  app: INestApplication,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const jsonLimit = env.HTTP_JSON_BODY_LIMIT ?? '1mb';
  const formLimit = env.HTTP_FORM_BODY_LIMIT ?? '256kb';
  const webhookLimit = env.HTTP_WEBHOOK_BODY_LIMIT ?? '1mb';
  app.use(
    '/api/v1/webhooks',
    express.raw({ type: 'application/json', limit: webhookLimit }),
  );
  app.use(
    '/api/webhooks',
    express.raw({ type: 'application/json', limit: webhookLimit }),
  );
  app.use(express.json({ limit: jsonLimit, strict: true }));
  app.use(
    express.urlencoded({
      extended: false,
      limit: formLimit,
      parameterLimit: 100,
    }),
  );
}

/** Security middleware: helmet, cookies and CORS. */
export function configureSecurity(
  app: INestApplication,
  env: NodeJS.ProcessEnv = process.env,
) {
  const production = env.NODE_ENV === 'production';

  const trustProxy = env.TRUST_PROXY?.trim();
  const trustProxyHops = env.TRUST_PROXY_HOPS ?? '0';
  if (trustProxy) {
    const entries = trustProxy
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean);
    if (
      entries.length === 0 ||
      entries.includes('*') ||
      entries.includes('true')
    ) {
      throw new Error(
        'TRUST_PROXY debe declarar IPs, subredes o nombres de rango explícitos',
      );
    }
    app.getHttpAdapter().getInstance().set('trust proxy', entries);
  } else {
    if (
      !/^\d+$/.test(trustProxyHops) ||
      !Number.isSafeInteger(Number(trustProxyHops))
    ) {
      throw new Error('TRUST_PROXY_HOPS debe ser un entero no negativo');
    }
    app
      .getHttpAdapter()
      .getInstance()
      .set('trust proxy', Number(trustProxyHops));
  }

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
    if (
      !parsed ||
      !['http:', 'https:'].includes(parsed.protocol) ||
      parsed.origin !== origin
    ) {
      throw new Error('CORS_ORIGINS debe contener orígenes HTTP(S) exactos');
    }
  }

  app.enableCors({
    origin: origins.length ? origins : false,
    credentials: true,
    allowedHeaders: CORS_ALLOWED_HEADERS,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    exposedHeaders: [
      'Retry-After',
      'RateLimit-Limit',
      'RateLimit-Remaining',
      'RateLimit-Reset',
      'x-request-id',
    ],
    maxAge: parsePositiveInt(env.CORS_MAX_AGE_SECONDS, 600),
    optionsSuccessStatus: 204,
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
    .setTitle('Cuadre POS API')
    .setDescription(
      'API multi-tenant para operaciones Retail, Gastronomía y B2B de Cuadre POS.',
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
      customSiteTitle: 'Cuadre POS API Docs',
      swaggerOptions: {
        persistAuthorization: true,
        displayRequestDuration: true,
        tryItOutEnabled: false,
      },
    },
  );
  return true;
}
