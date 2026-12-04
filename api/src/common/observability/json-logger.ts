import type { LoggerService, LogLevel } from '@nestjs/common';
import { currentRequestId } from './request-context.js';

const REDACTED_KEYS = /password|secret|authorization|cookie|token|api[-_]?key/i;

/** Minimal JSON logger for OCI/stdout. It deliberately never serializes request bodies. */
export class JsonLogger implements LoggerService {
  log(message: unknown, ...optionalParams: unknown[]): void {
    this.write('log', message, optionalParams);
  }

  error(message: unknown, ...optionalParams: unknown[]): void {
    this.write('error', message, optionalParams);
  }

  warn(message: unknown, ...optionalParams: unknown[]): void {
    this.write('warn', message, optionalParams);
  }

  debug(message: unknown, ...optionalParams: unknown[]): void {
    this.write('debug', message, optionalParams);
  }

  verbose(message: unknown, ...optionalParams: unknown[]): void {
    this.write('verbose', message, optionalParams);
  }

  fatal(message: unknown, ...optionalParams: unknown[]): void {
    this.write('fatal', message, optionalParams);
  }

  setLogLevels(_levels: LogLevel[]): void {
    // Runtime filtering belongs to the process/collector configuration.
  }

  private write(level: string, message: unknown, params: unknown[]): void {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      requestId: currentRequestId(),
      message: this.safe(message),
      context: this.safe(params),
    };
    const line = JSON.stringify(entry);
    if (level === 'error' || level === 'fatal')
      process.stderr.write(`${line}\n`);
    else process.stdout.write(`${line}\n`);
  }

  private safe(value: unknown, seen = new WeakSet<object>()): unknown {
    if (value instanceof Error) {
      return {
        name: value.name,
        message: this.sanitizeString(value.message),
        stack: value.stack ? this.sanitizeString(value.stack) : undefined,
      };
    }
    if (Array.isArray(value)) return value.map((item) => this.safe(item, seen));
    if (typeof value === 'string') return this.sanitizeString(value);
    if (!value || typeof value !== 'object') return value;
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        REDACTED_KEYS.test(key) ? '[REDACTED]' : this.safe(item, seen),
      ]),
    );
  }

  private sanitizeString(value: string): string {
    return value
      .replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [REDACTED]')
      .replace(/(rediss?:\/\/)[^@\s]+@/gi, '$1[REDACTED]@')
      .replace(/([?&](?:token|key|secret|password)=)[^&\s]+/gi, '$1[REDACTED]');
  }
}
