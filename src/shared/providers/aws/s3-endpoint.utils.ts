/**
 * Helpers for the path-style URLs of an S3-compatible endpoint
 * (`<endpoint>/<bucket>/<key>`), the only form LocalStack serves.
 */

/** Endpoint without trailing slash, or `null` when it is absent or invalid. */
export function normalizeS3Endpoint(endpoint?: string | null): string | null {
  const trimmed = endpoint?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

/** Public URL of an object stored behind the endpoint. */
export function buildS3EndpointObjectUrl(
  endpoint: string,
  bucketName: string,
  key: string,
): string {
  const encodedKey = key.split('/').map(encodeURIComponent).join('/');
  return `${endpoint}/${bucketName}/${encodedKey}`;
}

/**
 * Object key of a URL served by the endpoint for this bucket. Returns `null`
 * for another origin, another bucket, an empty key or a path traversal.
 */
export function extractS3EndpointKey(
  url: string,
  endpoint: string | null | undefined,
  bucketName: string | null | undefined,
): string | null {
  const origin = normalizeS3Endpoint(endpoint);
  if (!origin || !bucketName) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.origin !== origin) return null;

  let path: string;
  try {
    path = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
  } catch {
    return null;
  }
  const prefix = `${bucketName}/`;
  if (!path.startsWith(prefix)) return null;

  const key = path.slice(prefix.length);
  if (!key || key.split('/').includes('..')) return null;
  return key;
}
