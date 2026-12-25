import type { RequestHandler } from 'express';
import type { GatewayRequest } from '../types';
import { buildApiError } from '../types';

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  skipPaths?: string[];
  nowMs?: () => number;
}

interface BucketEntry {
  timestamps: number[];
}

export function createRateLimitMiddleware(options: RateLimitOptions): RequestHandler {
  const { windowMs, maxRequests, skipPaths = ['/health', '/hello'] } = options;
  const nowMs = options.nowMs ?? (() => Date.now());
  const buckets = new Map<string, BucketEntry>();
  const skipSet = new Set(skipPaths);

  return (req, res, next) => {
    if (skipSet.has(req.path)) {
      next();
      return;
    }

    const now = nowMs();
    const windowStart = now - windowMs;
    const gatewayReq = req as GatewayRequest;
    const forwardedFor = req.header('x-forwarded-for')?.split(',')[0]?.trim();
    const clientKey = gatewayReq.user?.uid || forwardedFor || req.ip || 'anonymous';

    let entry = buckets.get(clientKey);
    if (!entry) {
      entry = { timestamps: [] };
      buckets.set(clientKey, entry);
    }

    // Evict timestamps outside the sliding window
    entry.timestamps = entry.timestamps.filter((ts) => ts > windowStart);

    const resetEpochSeconds = Math.ceil((now + windowMs) / 1000);
    res.setHeader('X-RateLimit-Limit', String(maxRequests));
    res.setHeader('X-RateLimit-Reset', String(resetEpochSeconds));

    if (entry.timestamps.length >= maxRequests) {
      const oldestInWindow = entry.timestamps[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + windowMs - now) / 1000));
      res.setHeader('X-RateLimit-Remaining', '0');
      res.setHeader('Retry-After', String(retryAfterSeconds));
      res
        .status(429)
        .json(buildApiError(429, `Rate limit exceeded (${maxRequests} requests per ${Math.round(windowMs / 1000)}s)`));
      return;
    }

    entry.timestamps.push(now);
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, maxRequests - entry.timestamps.length)));
    next();
  };
}
