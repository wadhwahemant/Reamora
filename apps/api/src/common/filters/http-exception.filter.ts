import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

const STATUS_TO_CODE: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHENTICATED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'RESOURCE_NOT_FOUND',
  [HttpStatus.CONFLICT]: 'RESOURCE_CONFLICT',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'FILE_TOO_LARGE',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'UNPROCESSABLE_ENTITY',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMIT_EXCEEDED',
  [HttpStatus.BAD_GATEWAY]: 'EXTERNAL_PROVIDER_ERROR',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'SERVICE_UNAVAILABLE',
};

function isPrismaKnownError(err: unknown): err is { code: string; message: string } {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    typeof (err as { code: unknown }).code === 'string' &&
    (err as { code: string }).code.startsWith('P')
  );
}

/**
 * Global exception filter formatting all errors to the APi.md error envelope.
 */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();

      let code = STATUS_TO_CODE[status] ?? 'REQUEST_FAILED';
      let message = exception.message;
      let failedModel: string | undefined;
      let suggestedFallbackModels: string[] | undefined;

      if (typeof body === 'string') {
        message = body;
      } else if (typeof body === 'object' && body !== null) {
        const record = body as {
          code?: unknown;
          message?: unknown;
          failedModel?: unknown;
          suggestedFallbackModels?: unknown;
        };
        if (typeof record.code === 'string' && record.code.length > 0) {
          code = record.code;
        }
        if (Array.isArray(record.message)) {
          message = record.message.join('; ');
        } else if (typeof record.message === 'string' && record.message.length > 0) {
          message = record.message;
        }
        if (typeof record.failedModel === 'string' && record.failedModel.length > 0) {
          failedModel = record.failedModel;
        }
        if (Array.isArray(record.suggestedFallbackModels)) {
          suggestedFallbackModels = record.suggestedFallbackModels.filter(
            (m): m is string => typeof m === 'string' && m.length > 0,
          );
        }
      }

      res.status(status).json({
        success: false,
        error: {
          code,
          message,
          ...(failedModel ? { failedModel } : {}),
          ...(suggestedFallbackModels?.length ? { suggestedFallbackModels } : {}),
        },
      });
      return;
    }

    if (isPrismaKnownError(exception)) {
      if (exception.code === 'P2002') {
        res.status(HttpStatus.CONFLICT).json({
          success: false,
          error: {
            code: 'RESOURCE_CONFLICT',
            message: 'A conflicting record already exists.',
          },
        });
        return;
      }
      if (exception.code === 'P2025') {
        res.status(HttpStatus.NOT_FOUND).json({
          success: false,
          error: {
            code: 'RESOURCE_NOT_FOUND',
            message: 'The requested resource was not found.',
          },
        });
        return;
      }
      if (exception.code === 'P2003') {
        res.status(HttpStatus.BAD_REQUEST).json({
          success: false,
          error: {
            code: 'INVALID_REFERENCE',
            message: 'Referenced record does not exist.',
          },
        });
        return;
      }
      if (exception.code === 'P2021' || exception.code === 'P2022') {
        this.logger.error(
          `Database schema mismatch (${exception.code}): ${exception.message}`,
          exception instanceof Error ? exception.stack : undefined,
        );
        res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
          success: false,
          error: {
            code: 'DATABASE_SCHEMA_OUT_OF_SYNC',
            message:
              'Database schema is out of date. Please apply pending database migrations and try again.',
          },
        });
        return;
      }
      if (
        exception.code === 'P1001' ||
        exception.code === 'P1002' ||
        exception.code === 'P1008' ||
        exception.code === 'P1017'
      ) {
        this.logger.error(
          `Database connectivity error (${exception.code}): ${exception.message}`,
          exception instanceof Error ? exception.stack : undefined,
        );
        res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
          success: false,
          error: {
            code: 'DATABASE_UNAVAILABLE',
            message: 'Database service is temporarily unavailable. Please try again shortly.',
          },
        });
        return;
      }
    }

    const safeErrorMessage =
      exception instanceof Error
        ? `${exception.name}: ${exception.message}`
        : 'Unhandled non-error exception';
    this.logger.error(safeErrorMessage);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      },
    });
  }
}
