import { Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { requestContext } from './request-context.js';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

const requestLogger = new Logger('HttpRequest');

/** Express-compatible function installed before parsers so parser errors also get an ID. */
export function observeRequest(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const incoming = req.header('x-request-id');
  const requestId =
    incoming && REQUEST_ID_PATTERN.test(incoming) ? incoming : randomUUID();
  const startedAt = process.hrtime.bigint();
  res.setHeader('x-request-id', requestId);

  requestContext.run({ requestId }, () => {
    res.once('finish', () => {
      const durationMs =
        Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      requestLogger.log({
        event: 'http.request.completed',
        method: req.method,
        path: req.originalUrl.split('?')[0],
        statusCode: res.statusCode,
        durationMs: Number(durationMs.toFixed(2)),
        ip: req.ip,
      });
    });
    next();
  });
}
