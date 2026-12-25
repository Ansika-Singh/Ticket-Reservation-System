import crypto from 'node:crypto';
import type { RequestHandler } from 'express';
import type { AuthenticatedUser, GatewayRequest } from '../types';
import { buildApiError } from '../types';

export const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export interface JwkKey extends crypto.JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
}

export interface JwksResponse {
  keys: JwkKey[];
}

export type JwksFetcher = () => Promise<{ keys: JwkKey[]; maxAgeSeconds: number }>;

interface JwtHeader {
  alg?: string;
  kid?: string;
  typ?: string;
}

interface FirebaseJwtPayload {
  iss?: string;
  aud?: string;
  sub?: string;
  user_id?: string;
  email?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
}

const DEMO_TOKEN_USERS: Record<string, AuthenticatedUser> = {
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.bookhub_demo_token_sven_user_1': {
    uid: 'user-sven-01',
    email: 'sven@bookhub.demo',
    authSource: 'demo',
  },
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.bookhub_demo_token_user_2': {
    uid: 'user-demo-02',
    email: 'user2@bookhub.demo',
    authSource: 'demo',
  },
};

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 300;
}

export function createGoogleJwksFetcher(jwksUrl: string = FIREBASE_JWKS_URL): JwksFetcher {
  return async () => {
    const response = await fetch(jwksUrl, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      throw new Error(`Failed to fetch Firebase JWKS: HTTP ${response.status}`);
    }
    const body = (await response.json()) as JwksResponse;
    if (!body || !Array.isArray(body.keys)) {
      throw new Error('Invalid JWKS payload received from Google');
    }
    return {
      keys: body.keys,
      maxAgeSeconds: parseMaxAgeSeconds(response.headers.get('cache-control')),
    };
  };
}

function decodeBase64UrlJson<T>(segment: string): T {
  const json = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(json) as T;
}

function verifyDemoToken(token: string): AuthenticatedUser | null {
  if (DEMO_TOKEN_USERS[token]) {
    return DEMO_TOKEN_USERS[token];
  }
  if (token.startsWith('demo:')) {
    const uid = token.slice('demo:'.length).trim();
    if (/^[A-Za-z0-9_-]{1,64}$/.test(uid)) {
      return { uid, authSource: 'demo' };
    }
  }
  return null;
}

export interface FirebaseVerifierOptions {
  projectId: string;
  allowDemoTokens: boolean;
  jwksFetcher?: JwksFetcher;
  nowSeconds?: () => number;
}

export class FirebaseTokenVerifier {
  private readonly projectId: string;
  private readonly allowDemoTokens: boolean;
  private readonly jwksFetcher: JwksFetcher;
  private readonly nowSeconds: () => number;
  private cachedKeys = new Map<string, crypto.KeyObject>();
  private cacheExpiresAtMs = 0;

  constructor(options: FirebaseVerifierOptions) {
    this.projectId = options.projectId;
    this.allowDemoTokens = options.allowDemoTokens;
    this.jwksFetcher = options.jwksFetcher ?? createGoogleJwksFetcher();
    this.nowSeconds = options.nowSeconds ?? (() => Math.floor(Date.now() / 1000));
  }

  private async getPublicKey(kid: string): Promise<crypto.KeyObject | null> {
    if (Date.now() < this.cacheExpiresAtMs && this.cachedKeys.has(kid)) {
      return this.cachedKeys.get(kid) ?? null;
    }

    const { keys, maxAgeSeconds } = await this.jwksFetcher();
    const nextMap = new Map<string, crypto.KeyObject>();
    for (const jwk of keys) {
      if (jwk.kid) {
        nextMap.set(jwk.kid, crypto.createPublicKey({ key: jwk, format: 'jwk' }));
      }
    }
    this.cachedKeys = nextMap;
    this.cacheExpiresAtMs = Date.now() + maxAgeSeconds * 1000;
    return this.cachedKeys.get(kid) ?? null;
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    if (this.allowDemoTokens) {
      const demoUser = verifyDemoToken(token);
      if (demoUser) {
        return demoUser;
      }
    }

    if (!this.projectId) {
      throw new Error('Firebase Auth is not configured (FIREBASE_PROJECT_ID missing)');
    }

    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Malformed JWT token');
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const header = decodeBase64UrlJson<JwtHeader>(encodedHeader);
    if (header.alg !== 'RS256' || !header.kid) {
      throw new Error('Unsupported token algorithm or missing key id');
    }

    const publicKey = await this.getPublicKey(header.kid);
    if (!publicKey) {
      throw new Error('Signing key not found in Firebase JWKS');
    }

    const signingInput = Buffer.from(`${encodedHeader}.${encodedPayload}`, 'utf8');
    const signature = Buffer.from(encodedSignature, 'base64url');
    const signatureValid = crypto.verify('RSA-SHA256', signingInput, publicKey, signature);
    if (!signatureValid) {
      throw new Error('Invalid token signature');
    }

    const payload = decodeBase64UrlJson<FirebaseJwtPayload>(encodedPayload);
    const now = this.nowSeconds();
    const expectedIssuer = `https://securetoken.google.com/${this.projectId}`;

    if (payload.iss !== expectedIssuer) {
      throw new Error('Token issuer mismatch');
    }
    if (payload.aud !== this.projectId) {
      throw new Error('Token audience mismatch');
    }
    if (typeof payload.exp !== 'number' || payload.exp <= now) {
      throw new Error('Token has expired');
    }
    if (typeof payload.iat !== 'number' || payload.iat > now + 300) {
      throw new Error('Token issued-at claim is invalid');
    }

    const uid = payload.sub || payload.user_id;
    if (typeof uid !== 'string' || uid.trim().length === 0 || uid.length > 128) {
      throw new Error('Token subject (uid) is missing');
    }

    return {
      uid,
      email: typeof payload.email === 'string' ? payload.email : undefined,
      authSource: 'firebase',
    };
  }
}

export function createAuthMiddleware(
  verifier: FirebaseTokenVerifier,
  options: { required: boolean }
): RequestHandler {
  return async (req, res, next) => {
    const authHeader = req.header('authorization');

    if (!authHeader) {
      if (options.required) {
        res.status(401).json(buildApiError(401, 'Missing Authorization Bearer token'));
        return;
      }
      next();
      return;
    }

    const match = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!match || !match[1].trim()) {
      res.status(401).json(buildApiError(401, 'Invalid Authorization header format'));
      return;
    }

    try {
      const user = await verifier.verify(match[1].trim());
      (req as GatewayRequest).user = user;
      next();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid or expired Bearer token';
      res.status(401).json(buildApiError(401, message));
    }
  };
}
