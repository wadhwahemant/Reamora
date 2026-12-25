import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { map, type Observable } from 'rxjs';
import { RESPONSE_MESSAGE_KEY } from '../decorators/response-message.decorator.js';
import { SKIP_ENVELOPE_KEY } from '../decorators/skip-envelope.decorator.js';

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  message: string;
}

/**
 * Wraps controller responses in the standard APi.md `{ success, data, message }` envelope.
 */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_ENVELOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (skip) {
      return next.handle();
    }

    const customMessage = this.reflector.getAllAndOverride<string>(RESPONSE_MESSAGE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    return next.handle().pipe(
      map((data: unknown) => {
        if (data instanceof StreamableFile) {
          return data;
        }
        if (
          typeof data === 'object' &&
          data !== null &&
          'success' in data &&
          (data as { success?: unknown }).success === true
        ) {
          return data;
        }
        return {
          success: true,
          data,
          message: customMessage ?? 'Request completed successfully',
        } satisfies ApiSuccessEnvelope<unknown>;
      }),
    );
  }
}
