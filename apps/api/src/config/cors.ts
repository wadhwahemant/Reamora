/**
 * Parses comma-separated frontend origins from FRONTEND_URL / WEB_URL for strict CORS enforcement.
 */
export function getAllowedCorsOrigins(
  rawFrontendUrl = process.env.FRONTEND_URL,
  rawWebUrl = process.env.WEB_URL,
): string[] {
  const combined = [rawFrontendUrl, rawWebUrl]
    .filter((val): val is string => typeof val === 'string' && val.trim().length > 0)
    .join(',');

  const origins = Array.from(
    new Set(
      combined
        .split(',')
        .map((origin) => origin.trim().replace(/\/+$/, ''))
        .filter((origin) => Boolean(origin) && origin !== '*'),
    ),
  );

  return origins.length > 0 ? origins : ['http://localhost:3000'];
}

export function isAllowedOrigin(
  requestOrigin: string | undefined,
  allowedOrigins: string[],
): boolean {
  if (!requestOrigin) return false;
  const normalized = requestOrigin.trim().replace(/\/+$/, '');
  return allowedOrigins.includes(normalized);
}
