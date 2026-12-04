// src/config/configuration.ts
const environment = process.env.NODE_ENV || 'development';

/** Typed configuration factory loaded by ConfigModule (env vars with defaults). */
export default () => ({
  environment,
  port: parseInt(process.env.PORT || '3000', 10),
  http: {
    requestTimeoutMs: parseInt(
      process.env.HTTP_REQUEST_TIMEOUT_MS || '30000',
      10,
    ),
    headersTimeoutMs: parseInt(
      process.env.HTTP_HEADERS_TIMEOUT_MS || '15000',
      10,
    ),
    keepAliveTimeoutMs: parseInt(
      process.env.HTTP_KEEP_ALIVE_TIMEOUT_MS || '5000',
      10,
    ),
  },
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_NAME || 'fleetcore',
    ssl: process.env.DB_SSL === 'true',
    logging: process.env.DB_LOGGING === 'true',
    synchronize: process.env.DB_SYNCHRONIZE === 'true',
  },
  platformDatabase: {
    username: process.env.PLATFORM_DB_USERNAME,
    password: process.env.PLATFORM_DB_PASSWORD,
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    keyPrefix: process.env.REDIS_KEY_PREFIX || `cuadre:${environment}`,
    connectTimeoutMs: parseInt(
      process.env.REDIS_CONNECT_TIMEOUT_MS || '2000',
      10,
    ),
    commandTimeoutMs: parseInt(
      process.env.REDIS_COMMAND_TIMEOUT_MS || '1500',
      10,
    ),
  },
  health: {
    timeoutMs: parseInt(process.env.HEALTH_CHECK_TIMEOUT_MS || '1500', 10),
  },
});
