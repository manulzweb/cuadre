// src/common/filters/http-exception.filter.ts

import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { currentRequestId } from '../observability/request-context.js';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message: string | string[] = 'Internal server error';
    let details: Record<string, unknown> | undefined = undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
        code = this.getDefaultCodeForStatus(status);
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resObj = exceptionResponse as Record<string, unknown>;
        message =
          (resObj.message as string | string[] | undefined) ||
          exception.message;
        code =
          (resObj.code as string | undefined) ||
          this.getDefaultCodeForStatus(status);
        details =
          (resObj.details as Record<string, unknown> | undefined) ||
          (Array.isArray(resObj.message)
            ? { validationErrors: resObj.message }
            : undefined);
      }
    } else if (exception instanceof Error) {
      const transportError = exception as Error & {
        status?: number;
        statusCode?: number;
        type?: string;
      };
      if (
        'code' in exception &&
        (exception as { code: unknown }).code === 'EBADCSRFTOKEN'
      ) {
        status = HttpStatus.FORBIDDEN;
        code = 'AUTH_CSRF_INVALID';
        message = 'Token CSRF inválido o ausente';
      } else if (
        transportError.status === 413 ||
        transportError.statusCode === 413
      ) {
        status = HttpStatus.PAYLOAD_TOO_LARGE;
        code = 'PAYLOAD_TOO_LARGE';
        message = 'El cuerpo de la solicitud supera el límite permitido';
      } else if (transportError.type === 'entity.parse.failed') {
        status = HttpStatus.BAD_REQUEST;
        code = 'INVALID_JSON';
        message = 'El cuerpo JSON no es válido';
      } else {
        this.logger.error(
          `Unhandled error: ${exception.message}`,
          exception.stack,
        );
        message =
          process.env.NODE_ENV === 'production'
            ? 'Internal server error'
            : exception.message;
      }
    }

    response.status(status).json({
      statusCode: status,
      code,
      message,
      details,
      timestamp: new Date().toISOString(),
      path: request.originalUrl.split('?')[0],
      requestId: currentRequestId(),
    });
  }

  private getDefaultCodeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.BAD_REQUEST:
        return 'VALIDATION_ERROR';
      case HttpStatus.UNAUTHORIZED:
        return 'AUTH_INVALID_CREDENTIALS';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN_ROLE';
      case HttpStatus.NOT_FOUND:
        return 'RESOURCE_NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'RESOURCE_CONFLICT';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMITED';
      case HttpStatus.SERVICE_UNAVAILABLE:
        return 'SERVICE_UNAVAILABLE';
      default:
        return 'ERROR';
    }
  }
}
