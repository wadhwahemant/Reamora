import {
  INestApplication,
  RequestMethod,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { ResponseEnvelopeInterceptor } from './common/interceptors/response-envelope.interceptor.js';
import { getAllowedCorsOrigins } from './config/cors.js';

/**
 * Applies shared HTTP configuration for both production bootstrap and e2e tests.
 */
export function configureApp(app: INestApplication): void {
  app.enableCors({
    origin: getAllowedCorsOrigins(),
    credentials: true,
  });

  app.setGlobalPrefix('api/v1', {
    exclude: [
      { path: '', method: RequestMethod.GET },
      { path: 'health', method: RequestMethod.GET },
    ],
  });

  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor(app.get(Reflector)));
  app.enableShutdownHooks();
}
