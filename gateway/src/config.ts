import 'dotenv/config';

export interface GatewayConfig {
  nodeEnv: string;
  port: number;
  firebaseProjectId: string;
  allowDemoTokens: boolean;
  requireAuthOnReads: boolean;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  upstreams: {
    searchUrl: string;
    eventUrl: string;
    eventPathPrefix: string;
    bookingUrl: string;
    bookingPathPrefix: string;
    timeoutMs: number;
  };
  gatewaySharedSecret: string;
  corsOrigins: string[];
}

function parsePositiveInt(raw: string | undefined, fallback: number, name: string): number {
  if (!raw || raw.trim() === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Invalid positive integer for ${name}: ${raw}`);
  }
  return parsed;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (!raw || raw.trim() === '') return fallback;
  return raw.trim().toLowerCase() === 'true';
}

function normalizeUrl(raw: string | undefined, fallback: string): string {
  const value = (raw ?? fallback).trim();
  return value.replace(/\/+$/, '');
}

function normalizePathPrefix(raw: string | undefined, fallback: string): string {
  const value = (raw ?? fallback).trim();
  if (!value || value === '/') return '';
  const withLeading = value.startsWith('/') ? value : `/${value}`;
  return withLeading.replace(/\/+$/, '');
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): GatewayConfig {
  const nodeEnv = (env.NODE_ENV ?? 'development').trim();
  const firebaseProjectId = (env.FIREBASE_PROJECT_ID ?? '').trim();
  const allowDemoTokens = parseBool(env.ALLOW_DEMO_TOKENS, nodeEnv !== 'production');
  const gatewaySharedSecret = (env.GATEWAY_SHARED_SECRET ?? '').trim();

  if (nodeEnv === 'production') {
    if (allowDemoTokens) {
      throw new Error('ALLOW_DEMO_TOKENS must be false when NODE_ENV=production');
    }
    if (!firebaseProjectId) {
      throw new Error('FIREBASE_PROJECT_ID is required when NODE_ENV=production');
    }
    if (
      gatewaySharedSecret &&
      (gatewaySharedSecret.length < 32 || gatewaySharedSecret.includes('change_me'))
    ) {
      throw new Error('GATEWAY_SHARED_SECRET must be a strong production secret (>= 32 chars)');
    }
  }

  const corsOrigins = (env.CORS_ORIGINS ?? 'http://localhost:3000,http://localhost:4200,http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    nodeEnv,
    port: parsePositiveInt(env.PORT, 8090, 'PORT'),
    firebaseProjectId,
    allowDemoTokens,
    requireAuthOnReads: parseBool(env.REQUIRE_AUTH_ON_READS, false),
    rateLimitWindowMs: parsePositiveInt(env.RATE_LIMIT_WINDOW_MS, 60000, 'RATE_LIMIT_WINDOW_MS'),
    rateLimitMaxRequests: parsePositiveInt(
      env.RATE_LIMIT_MAX_REQUESTS,
      30,
      'RATE_LIMIT_MAX_REQUESTS'
    ),
    upstreams: {
      searchUrl: normalizeUrl(env.SEARCH_SERVICE_URL, 'http://localhost:8081'),
      eventUrl: normalizeUrl(env.EVENT_SERVICE_URL, 'http://localhost:8080'),
      eventPathPrefix: normalizePathPrefix(env.EVENT_SERVICE_PATH_PREFIX, '/eventService'),
      bookingUrl: normalizeUrl(env.BOOKING_SERVICE_URL, 'http://localhost:3001'),
      bookingPathPrefix: normalizePathPrefix(env.BOOKING_SERVICE_PATH_PREFIX, '/api/bookings'),
      timeoutMs: parsePositiveInt(env.PROXY_TIMEOUT_MS, 6000, 'PROXY_TIMEOUT_MS'),
    },
    gatewaySharedSecret,
    corsOrigins,
  };
}
