import type { ArgumentsHost } from '@nestjs/common';
import { HttpStatus } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

function createMockHost() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;

  return { host, status, json };
}

describe('HttpExceptionFilter', () => {
  it('maps Prisma P2022 missing-column errors to 503 DATABASE_SCHEMA_OUT_OF_SYNC without leaking column names', () => {
    const filter = new HttpExceptionFilter();
    const { host, status, json } = createMockHost();

    const prismaError = Object.assign(
      new Error('The column `books.source` does not exist in the current database.'),
      { code: 'P2022' },
    );

    filter.catch(prismaError, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'DATABASE_SCHEMA_OUT_OF_SYNC',
        message:
          'Database schema is out of date. Please apply pending database migrations and try again.',
      },
    });
  });

  it('maps Prisma P2021 missing-table errors to 503 DATABASE_SCHEMA_OUT_OF_SYNC', () => {
    const filter = new HttpExceptionFilter();
    const { host, status, json } = createMockHost();

    const prismaError = Object.assign(
      new Error('The table `public.user_library_books` does not exist in the current database.'),
      { code: 'P2021' },
    );

    filter.catch(prismaError, host);

    expect(status).toHaveBeenCalledWith(HttpStatus.SERVICE_UNAVAILABLE);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'DATABASE_SCHEMA_OUT_OF_SYNC',
        message:
          'Database schema is out of date. Please apply pending database migrations and try again.',
      },
    });
  });

  it('returns generic 500 for unexpected errors without leaking internal details', () => {
    const filter = new HttpExceptionFilter();
    const { host, status, json } = createMockHost();

    filter.catch(new Error('secret database connection string'), host);

    expect(status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Internal server error',
      },
    });
  });
});
