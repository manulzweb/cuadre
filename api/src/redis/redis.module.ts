// src/redis/redis.module.ts
import { Global, Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { RedisModule } from '@nestjs-modules/ioredis';
import type { RedisModuleOptions } from '@nestjs-modules/ioredis';
import { RedisService } from './redis.service.js';

@Global()
@Module({
  imports: [
    RedisModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService): RedisModuleOptions => {
        const logger = new Logger('Redis');

        return {
          type: 'single',
          url: config.get<string>('redis.url'),
          options: {
            connectTimeout: config.get<number>('redis.connectTimeoutMs', 2000),
            commandTimeout: config.get<number>('redis.commandTimeoutMs', 1500),
            maxRetriesPerRequest: 1,
            enableOfflineQueue: false,
            enableReadyCheck: true,
            retryStrategy: (attempt) => Math.min(attempt * 200, 2000),
          },
          onClientReady: (client) => {
            client.on('error', (error) => {
              logger.warn(`Redis connection error: ${error.message}`);
            });
          },
        };
      },
    }),
  ],
  providers: [RedisService],
  exports: [RedisService],
})
export class AppRedisModule {}
