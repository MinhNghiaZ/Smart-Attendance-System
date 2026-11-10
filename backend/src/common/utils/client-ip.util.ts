import type { Request } from 'express';

/**
 * Extracts the genuine client IP address from an HTTP request.
 *
 * Evaluation hierarchy:
 * 1. `cf-connecting-ip`: Injected by Cloudflare Edge; cannot be spoofed by external clients when proxied.
 * 2. `x-forwarded-for`: Standard proxy chain (`client, proxy1, proxy2`). Leftmost entry is the client IP.
 * 3. `x-real-ip`: Standard single reverse proxy header.
 * 4. Fallback: `req.ip` or `req.socket?.remoteAddress` or `'0.0.0.0'` (local development & unit testing).
 *
 * @param req - Express Request object (or partial mock)
 * @returns Sanitized client IP address string
 */
export function getClientIp(req: Request | any): string {
  if (!req) return '0.0.0.0';

  // 1. Cloudflare header
  const cfIp = req.headers?.['cf-connecting-ip'];
  if (cfIp) {
    const raw = Array.isArray(cfIp) ? cfIp[0] : cfIp;
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed) return trimmed;
  }

  // 2. X-Forwarded-For: client is the first IP before the comma
  const xForwardedFor = req.headers?.['x-forwarded-for'];
  if (xForwardedFor) {
    const raw = Array.isArray(xForwardedFor) ? xForwardedFor[0] : xForwardedFor;
    if (typeof raw === 'string') {
      const firstIp = raw.split(',')[0].trim();
      if (firstIp) return firstIp;
    }
  }

  // 3. X-Real-IP
  const xRealIp = req.headers?.['x-real-ip'];
  if (xRealIp) {
    const raw = Array.isArray(xRealIp) ? xRealIp[0] : xRealIp;
    const trimmed = typeof raw === 'string' ? raw.trim() : '';
    if (trimmed) return trimmed;
  }

  // 4. Express req.ip or raw socket fallback
  return req.ip ?? req.socket?.remoteAddress ?? '0.0.0.0';
}
