import express, { type ErrorRequestHandler, type Express } from 'express';
import type { GatewayConfig } from './config';
import { createAuthMiddleware, FirebaseTokenVerifier, type JwksFetcher } from './middleware/auth';
import { createCorsMiddleware } from './middleware/cors';
import { createRateLimitMiddleware } from './middleware/rateLimit';
import { createHealthRouter } from './routes/health';
import { createGatewayRoutes, type FetchImpl } from './routes/proxy';
import { buildApiError } from './types';

export interface CreateAppOptions {
  config: GatewayConfig;
  jwksFetcher?: JwksFetcher;
  fetchImpl?: FetchImpl;
  nowMs?: () => number;
  nowSeconds?: () => number;
}

export function createApp(options: CreateAppOptions): Express {
  const { config } = options;
  const app = express();

  app.set('trust proxy', true);
  app.use(createCorsMiddleware(config.corsOrigins));
  app.use(express.json({ limit: '1mb' }));

  const verifier = new FirebaseTokenVerifier({
    projectId: config.firebaseProjectId,
    allowDemoTokens: config.allowDemoTokens,
    jwksFetcher: options.jwksFetcher,
    nowSeconds: options.nowSeconds,
  });

  const optionalAuth = createAuthMiddleware(verifier, { required: config.requireAuthOnReads });
  const requiredAuth = createAuthMiddleware(verifier, { required: true });

  const rateLimiter = createRateLimitMiddleware({
    windowMs: config.rateLimitWindowMs,
    maxRequests: config.rateLimitMaxRequests,
    skipPaths: ['/health', '/hello'],
    nowMs: options.nowMs,
  });

  // Health & Week 1 hello-world routes
  app.use(createHealthRouter(config));

  const proxies = createGatewayRoutes(config, options.fetchImpl);

  // Public/optional-auth discovery routes (rate-limited)
  app.use('/v1/search', optionalAuth, rateLimiter, proxies.searchProxy);
  app.use('/events', optionalAuth, rateLimiter, proxies.eventProxy);

  // Authenticated booking routes (Firebase Auth required -> rate limit -> proxy)
  app.use('/bookings', requiredAuth, rateLimiter, proxies.bookingProxy);

  // 404 fallback
  app.use((_req, res) => {
    res.status(404).json(buildApiError(404, 'Route not found on API Gateway'));
  });

  // Handle malformed JSON & unexpected errors cleanly using ApiErrorShape
  const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      res.status(400).json(buildApiError(400, 'Malformed JSON request body'));
      return;
    }
    console.error('[gateway] Unexpected error:', err);
    res.status(500).json(buildApiError(500, 'Internal gateway error'));
  };

  app.use(errorHandler);
  return app;
}
