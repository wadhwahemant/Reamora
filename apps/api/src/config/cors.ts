/**
 * Parses comma-separated frontend origins for CORS configuration.
 */
export function getAllowedCorsOrigins(rawWebUrl = process.env.WEB_URL): string[] {
  const origins = (rawWebUrl ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length > 0 ? origins : ['http://localhost:3000'];
}
