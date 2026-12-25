import type { Request, RequestHandler, Response } from 'express';
import type { GatewayConfig } from '../config';
import type { GatewayRequest } from '../types';
import { buildApiError } from '../types';

export type FetchImpl = typeof fetch;

export interface ProxyTargetOptions {
  baseUrl: string;
  timeoutMs: number;
  gatewaySharedSecret?: string;
  rewritePath?: (originalUrl: string) => string;
  fetchImpl?: FetchImpl;
}

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
  'content-length',
]);

export function createServiceProxy(options: ProxyTargetOptions): RequestHandler {
  const fetchImpl = options.fetchImpl ?? fetch;

  return async (req: Request, res: Response) => {
    const targetPath = options.rewritePath ? options.rewritePath(req.originalUrl) : req.originalUrl;
    const targetUrl = `${options.baseUrl}${targetPath}`;

    const outboundHeaders = new Headers();
    for (const [key, rawValue] of Object.entries(req.headers)) {
      const lower = key.toLowerCase();
      if (HOP_BY_HOP_HEADERS.has(lower)) continue;
      // Never allow clients to spoof internal gateway trust headers
      if (lower === 'x-gateway-secret' || lower === 'x-user-id') continue;

      if (Array.isArray(rawValue)) {
        rawValue.forEach((v) => outboundHeaders.append(key, v));
      } else if (typeof rawValue === 'string') {
        outboundHeaders.set(key, rawValue);
      }
    }

    const gatewayReq = req as GatewayRequest;
    if (options.gatewaySharedSecret) {
      outboundHeaders.set('x-gateway-secret', options.gatewaySharedSecret);
    }
    if (gatewayReq.user?.uid) {
      outboundHeaders.set('x-user-id', gatewayReq.user.uid);
    }

    let body: string | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
      if (typeof req.body === 'string') {
        body = req.body;
      } else if (Buffer.isBuffer(req.body)) {
        body = req.body.toString('utf8');
      } else if (Object.keys(req.body).length > 0) {
        body = JSON.stringify(req.body);
        if (!outboundHeaders.has('content-type')) {
          outboundHeaders.set('content-type', 'application/json');
        }
      }
    }

    try {
      const upstreamResponse = await fetchImpl(targetUrl, {
        method: req.method,
        headers: outboundHeaders,
        body,
        signal: AbortSignal.timeout(options.timeoutMs),
      });

      upstreamResponse.headers.forEach((value, key) => {
        if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
          res.setHeader(key, value);
        }
      });

      const buffer = Buffer.from(await upstreamResponse.arrayBuffer());
      res.status(upstreamResponse.status).send(buffer);
    } catch (err) {
      const isTimeout = err instanceof DOMException && err.name === 'TimeoutError';
      const status = isTimeout ? 504 : 503;
      const message = isTimeout
        ? 'Upstream service timed out'
        : 'Upstream service unavailable or unreachable';
      res.status(status).json(buildApiError(status, message));
    }
  };
}

export function rewriteEventPath(originalUrl: string, targetPrefix: string): string {
  const [pathname, query] = originalUrl.split('?');
  const suffix = pathname.replace(/^\/events/, '');
  const rewritten = `${targetPrefix}${suffix}` || '/';
  return query ? `${rewritten}?${query}` : rewritten;
}

export function rewriteBookingPath(originalUrl: string, targetPrefix: string = '/api/bookings'): string {
  const [pathname, query] = originalUrl.split('?');
  const suffix = pathname.replace(/^\/bookings/, '');
  const rewritten = `${targetPrefix}${suffix}` || '/';
  return query ? `${rewritten}?${query}` : rewritten;
}

export function createGatewayRoutes(
  config: GatewayConfig,
  fetchImpl?: FetchImpl
): {
  searchProxy: RequestHandler;
  eventProxy: RequestHandler;
  bookingProxy: RequestHandler;
} {
  return {
    searchProxy: createServiceProxy({
      baseUrl: config.upstreams.searchUrl,
      timeoutMs: config.upstreams.timeoutMs,
      fetchImpl,
    }),
    eventProxy: createServiceProxy({
      baseUrl: config.upstreams.eventUrl,
      timeoutMs: config.upstreams.timeoutMs,
      rewritePath: (url) => rewriteEventPath(url, config.upstreams.eventPathPrefix),
      fetchImpl,
    }),
    bookingProxy: createServiceProxy({
      baseUrl: config.upstreams.bookingUrl,
      timeoutMs: config.upstreams.timeoutMs,
      gatewaySharedSecret: config.gatewaySharedSecret,
      rewritePath: (url) => rewriteBookingPath(url, config.upstreams.bookingPathPrefix),
      fetchImpl,
    }),
  };
}
