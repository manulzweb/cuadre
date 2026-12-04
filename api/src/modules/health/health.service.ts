// src/modules/health/health.service.ts
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { withTimeout } from '../../common/utils/with-timeout.js';
import { RedisService } from '../../redis/redis.service.js';

export interface ReadinessResult {
  postgres: 'up' | 'down';
  redis: 'up' | 'down';
}

@Injectable()
export class HealthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  async readiness(): Promise<ReadinessResult> {
    const timeoutMs = this.config.get<number>('health.timeoutMs', 1500);
    const [postgres, redis] = await Promise.all([
      this.checkPostgres(timeoutMs),
      this.redis.ping(timeoutMs),
    ]);

    return {
      postgres: postgres ? 'up' : 'down',
      redis: redis ? 'up' : 'down',
    };
  }

  private async checkPostgres(timeoutMs: number): Promise<boolean> {
    if (!this.dataSource.isInitialized) return false;

    try {
      await withTimeout(
        this.dataSource.query('SELECT 1'),
        timeoutMs,
        `PostgreSQL health check timed out after ${timeoutMs}ms`,
      );
      return true;
    } catch {
      return false;
    }
  }
}
