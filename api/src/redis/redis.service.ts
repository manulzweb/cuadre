// src/redis/redis.service.ts
import { Injectable, Logger } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import type { Redis } from 'ioredis';
import { withTimeout } from '../common/utils/with-timeout.js';
import { RedisUnavailableError } from './redis.errors.js';

@Injectable()
export class RedisService {
  private readonly logger = new Logger(RedisService.name);

  constructor(@InjectRedis() private readonly client: Redis) {}

  async ping(timeoutMs: number): Promise<boolean> {
    if (this.client.status !== 'ready') return false;

    try {
      const response = await withTimeout(
        this.client.ping(),
        timeoutMs,
        `Redis ping timed out after ${timeoutMs}ms`,
      );
      return response === 'PONG';
    } catch (error) {
      this.logger.warn(
        `Redis ping failed: ${error instanceof Error ? error.message : 'unknown error'}`,
      );
      return false;
    }
  }

  async eval(
    script: string,
    keys: string[],
    args: (string | number)[],
  ): Promise<unknown> {
    try {
      return await this.client.eval(script, keys.length, ...keys, ...args);
    } catch (error) {
      throw new RedisUnavailableError(error);
    }
  }
}
