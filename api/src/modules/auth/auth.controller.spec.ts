import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { configureApp, configureSecurity } from '../../app.setup.js';
import { RedisUnavailableError } from '../../redis/redis.errors.js';
import { RedisService } from '../../redis/redis.service.js';
import { HealthModule } from '../health/health.module.js';
import { AuthModule } from './auth.module.js';

class TestDependencies {}

describe('Auth skeleton (HTTP)', () => {
  let app: INestApplication<App>;
  let redisPing: ReturnType<typeof vi.fn>;
  let redisEval: ReturnType<typeof vi.fn>;
  let postgresQuery: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    redisPing = vi.fn().mockResolvedValue(true);
    redisEval = vi.fn().mockResolvedValue([1, 60_000]);
    postgresQuery = vi.fn().mockResolvedValue([{ '?column?': 1 }]);

    const providers = [
        {
          provide: RedisService,
          useValue: { ping: redisPing, eval: redisEval },
        },
        {
          provide: DataSource,
          useValue: { isInitialized: true, query: postgresQuery },
        },
        {
          provide: ConfigService,
          useValue: {
            get: (_key: string, fallback: unknown) => fallback,
            getOrThrow: () => 'fixture-secret',
          },
        },
    ];
    const moduleFixture = await Test.createTestingModule({
      imports: [{ module: TestDependencies, global: true, providers, exports: providers.map(({ provide }) => provide) }, AuthModule, HealthModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureApp(app);
    configureSecurity(app, { ...process.env, NODE_ENV: 'test' });
    await app.init();
  });

  afterEach(async () => {
    await app?.close();
  });

  it('expone el token CSRF en JSON y en una cookie host-only', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/auth/csrf')
      .set('x-auth-channel', 'pos')
      .expect(200);

    expect(response.body.csrfToken).toEqual(expect.any(String));
    expect(response.body.expiresAt).toEqual(expect.any(String));

    const cookies = response.headers['set-cookie'] as unknown as string[];
    const csrfCookie = cookies.find((cookie) =>
      cookie.startsWith('cuadre_csrf_pos='),
    );

    expect(csrfCookie).toContain('Path=/api/auth');
    expect(csrfCookie).toContain('HttpOnly');
  });

  it('rechaza refresh sin cookie de sesión', async () => {
    const csrfResponse = await request(app.getHttpServer())
      .get('/api/auth/csrf')
      .set('x-auth-channel', 'pos')
      .expect(200);
    const cookies = csrfResponse.headers['set-cookie'] as unknown as string[];
    const cookieHeader = cookies
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    const response = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('x-auth-channel', 'pos')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', csrfResponse.body.csrfToken)
      .expect(401);

    expect(response.body.code).toBe('REFRESH_TOKEN_INVALID');
  });

  it('rechaza refresh sin token CSRF', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('x-auth-channel', 'pos')
      .expect(403);

    expect(response.body.code).toBe('AUTH_CSRF_INVALID');
  });

  it('responde 429 con Retry-After cuando se excede el límite de refresh', async () => {
    redisEval.mockResolvedValueOnce([21, 30_000]);

    const response = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('x-auth-channel', 'pos')
      .set('Cookie', 'cuadre_csrf_pos=fixture')
      .set('x-csrf-token', 'fixture')
      .expect(429);

    expect(response.body.code).toBe('RATE_LIMITED');
    expect(response.headers['retry-after']).toBe('30');
  });

  it('responde 503 REDIS_UNAVAILABLE si Redis falla en refresh', async () => {
    redisEval.mockRejectedValueOnce(new RedisUnavailableError());

    const response = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('x-auth-channel', 'pos')
      .set('Cookie', 'cuadre_csrf_pos=fixture')
      .set('x-csrf-token', 'fixture')
      .expect(503);

    expect(response.body.code).toBe('REDIS_UNAVAILABLE');
  });

  it('logout limpia las cookies de refresh y CSRF', async () => {
    const csrfResponse = await request(app.getHttpServer())
      .get('/api/auth/csrf')
      .set('x-auth-channel', 'pos')
      .expect(200);
    const cookies = csrfResponse.headers['set-cookie'] as unknown as string[];
    const cookieHeader = cookies
      .map((cookie) => cookie.split(';')[0])
      .join('; ');

    const response = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('x-auth-channel', 'pos')
      .set('Cookie', cookieHeader)
      .set('x-csrf-token', csrfResponse.body.csrfToken)
      .expect(204);

    const clearedCookies = response.headers['set-cookie'] as unknown as string[];
    expect(clearedCookies.some((cookie) => cookie.startsWith('pos_rt=;'))).toBe(
      true,
    );
    expect(
      clearedCookies.some((cookie) => cookie.startsWith('plt_rt=;')),
    ).toBe(false);
    expect(
      clearedCookies.some((cookie) => cookie.startsWith('cuadre_csrf_pos=;')),
    ).toBe(true);
  });

  it('expone liveness y readiness fuera del prefijo y versionado', async () => {
    await request(app.getHttpServer()).get('/health').expect(200);

    const response = await request(app.getHttpServer())
      .get('/health/ready')
      .expect(200);

    expect(response.body.status).toBe('ready');
    expect(response.body.checks).toEqual({ postgres: 'up', redis: 'up' });
  });

  it('readiness responde 503 cuando una dependencia falla', async () => {
    redisPing.mockResolvedValueOnce(false);

    const response = await request(app.getHttpServer())
      .get('/health/ready')
      .expect(503);

    expect(response.body.code).toBe('SERVICE_UNAVAILABLE');
    expect(response.body.details).toEqual({
      postgres: 'up',
      redis: 'down',
    });
  });
});
