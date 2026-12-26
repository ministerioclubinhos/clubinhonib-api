export const PUSH_TTL_MS = 15 * 60_000;
export const PUSH_LEASE_MS = 30 * 86400_000;
export const PUSH_ATTEMPTS = 5;
export function pushConfig() {
  const {
    WEB_PUSH_ENABLED,
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: subject,
  } = process.env;
  return WEB_PUSH_ENABLED === 'true' && publicKey && privateKey && subject
    ? { publicKey, privateKey, subject }
    : null;
}
export function allowedEndpoint(raw: string) {
  try {
    const url = new URL(raw);
    return (
      raw === url.href &&
      url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.port &&
      !url.hash &&
      url.pathname.length > 1 &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[a-z0-9-]+\.)?push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(
        url.hostname,
      )
    );
  } catch {
    return false;
  }
}
