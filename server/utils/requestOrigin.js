/**
 * Distinguishes requests made on this machine from requests that arrived
 * through any proxy or tunnel (Vite dev proxy excepted, which adds no headers).
 *
 * A request is "local" only if the TCP peer is loopback AND it carries no
 * forwarding headers. Tunnels such as cloudflared also connect from loopback,
 * but Cloudflare always adds CF-Connecting-IP / X-Forwarded-For, and a remote
 * client cannot strip headers that the edge adds, so tunnelled traffic is
 * never treated as local. Development-only conveniences (reset links in API
 * responses, stack traces, relaxed rate limits, seeded demo passwords) are
 * gated on this, so exposing a dev-mode server does not leak them.
 */
const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const FORWARDING_HEADERS = ['x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'forwarded', 'cf-connecting-ip', 'cf-ray', 'true-client-ip', 'x-vercel-id'];

export function isLocalRequest(req) {
  if (!req) return false;
  if (!LOOPBACK.has(req.socket?.remoteAddress)) return false;
  return !FORWARDING_HEADERS.some((h) => req.headers[h] !== undefined);
}
