// src/config/env.validation.ts

import { plainToInstance, Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

/** Supported values for `NODE_ENV`. */
export enum Environment {
  Local = 'local',
  Development = 'development',
  Test = 'test',
  Staging = 'staging',
  Production = 'production',
}

/** Schema (with defaults) of the environment variables the app accepts. */
export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @IsNumber()
  @Min(1)
  @IsOptional()
  PORT: number = 3000;

  @IsString()
  @IsOptional()
  DB_HOST?: string = 'localhost';

  @IsNumber()
  @IsOptional()
  DB_PORT: number = 5432;

  @IsString()
  @IsOptional()
  DB_USERNAME?: string = 'postgres';

  @IsString()
  @IsOptional()
  DB_PASSWORD?: string = 'postgres';

  @IsString()
  @IsOptional()
  DB_NAME?: string = 'fleetcore';

  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  @IsOptional()
  DB_SSL: boolean = false;

  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  @IsOptional()
  DB_LOGGING: boolean = false;

  @Transform(({ obj, key }) => obj[key] === true || obj[key] === 'true')
  @IsBoolean()
  @IsOptional()
  DB_SYNCHRONIZE: boolean = false;

  @IsString()
  @IsOptional()
  PLATFORM_DB_USERNAME?: string;

  @IsString()
  @IsOptional()
  PLATFORM_DB_PASSWORD?: string;

  @IsString()
  @MinLength(8)
  JWT_SECRET: string;

  @IsString()
  @IsOptional()
  JWT_EXPIRES_IN: string = '1h';

  @IsString()
  @MinLength(1)
  API_KEYS: string;

  @IsString()
  @IsOptional()
  CORS_ORIGINS?: string;

  @IsNumber()
  @Min(1)
  @IsOptional()
  CORS_MAX_AGE_SECONDS: number = 600;

  @IsString()
  @IsOptional()
  TRUST_PROXY?: string;

  @IsNumber()
  @Min(0)
  @IsOptional()
  TRUST_PROXY_HOPS: number = 0;

  @IsString()
  @Matches(/^[1-9]\d*(b|kb|mb)$/i)
  @IsOptional()
  HTTP_JSON_BODY_LIMIT: string = '1mb';

  @IsString()
  @Matches(/^[1-9]\d*(b|kb|mb)$/i)
  @IsOptional()
  HTTP_FORM_BODY_LIMIT: string = '256kb';

  @IsString()
  @Matches(/^[1-9]\d*(b|kb|mb)$/i)
  @IsOptional()
  HTTP_WEBHOOK_BODY_LIMIT: string = '1mb';

  @IsNumber()
  @Min(1000)
  @IsOptional()
  HTTP_REQUEST_TIMEOUT_MS: number = 30000;

  @IsNumber()
  @Min(1000)
  @IsOptional()
  HTTP_HEADERS_TIMEOUT_MS: number = 15000;

  @IsNumber()
  @Min(1000)
  @IsOptional()
  HTTP_KEEP_ALIVE_TIMEOUT_MS: number = 5000;

  @IsNumber()
  @Min(1)
  @IsOptional()
  THROTTLE_LOGIN_LIMIT: number = 5;

  @IsNumber()
  @Min(1)
  @IsOptional()
  THROTTLE_REFRESH_LIMIT: number = 20;

  @IsNumber()
  @Min(1)
  @IsOptional()
  THROTTLE_PRIVATE_LIMIT: number = 120;

  @IsString()
  @Matches(/^rediss?:\/\/\S+$/i, {
    message: 'REDIS_URL debe usar el esquema redis:// o rediss://',
  })
  @IsOptional()
  REDIS_URL: string = 'redis://localhost:6379';

  @IsString()
  @IsOptional()
  REDIS_KEY_PREFIX?: string;

  @IsNumber()
  @Min(1)
  @IsOptional()
  REDIS_CONNECT_TIMEOUT_MS: number = 2000;

  @IsNumber()
  @Min(1)
  @IsOptional()
  REDIS_COMMAND_TIMEOUT_MS: number = 1500;

  @IsNumber()
  @Min(1)
  @IsOptional()
  HEALTH_CHECK_TIMEOUT_MS: number = 1500;
}

/**
 * ConfigModule `validate` hook: converts and validates raw env vars and, in
 * production, rejects weak or example secrets.
 * @throws Error when validation fails.
 */
export function validate(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(
      `Error de validación de variables de entorno: ${errors.toString()}`,
    );
  }

  if (validatedConfig.NODE_ENV === Environment.Production) {
    const problems = validateProductionSecrets(validatedConfig);
    if (problems.length > 0) {
      throw new Error(
        `Error de validación de variables de entorno: ${problems.join('; ')}`,
      );
    }
  }

  if (
    validatedConfig.HTTP_HEADERS_TIMEOUT_MS >
    validatedConfig.HTTP_REQUEST_TIMEOUT_MS
  ) {
    throw new Error(
      'Error de validación de variables de entorno: HTTP_HEADERS_TIMEOUT_MS no puede superar HTTP_REQUEST_TIMEOUT_MS',
    );
  }

  return validatedConfig;
}

/** Sample API keys shipped in example configs; forbidden in production. */
const EXAMPLE_API_KEYS = ['demo-key-partner-1', 'demo-key-partner-2'];

/** Returns the list of production-only problems with JWT_SECRET and API_KEYS. */
function validateProductionSecrets(config: EnvironmentVariables): string[] {
  const problems: string[] = [];
  const secret = config.JWT_SECRET;

  if (secret.toLowerCase().includes('cambia')) {
    problems.push(
      'JWT_SECRET usa un valor de ejemplo no permitido en producción',
    );
  }
  if (secret.length < 32) {
    problems.push('JWT_SECRET debe tener al menos 32 caracteres en producción');
  }

  if (!config.CORS_ORIGINS?.trim()) {
    problems.push('CORS_ORIGINS es obligatorio en producción');
  }
  if (config.DB_SYNCHRONIZE) {
    problems.push('DB_SYNCHRONIZE debe estar desactivado en producción');
  }

  const keys = config.API_KEYS.split(',')
    .map((k) => k.trim())
    .filter((k) => k.length > 0);
  if (keys.some((k) => k.startsWith('demo-') || EXAMPLE_API_KEYS.includes(k))) {
    problems.push(
      'API_KEYS contiene claves de ejemplo no permitidas en producción',
    );
  }

  return problems;
}
