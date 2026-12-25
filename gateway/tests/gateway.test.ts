import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../src/app';
import { loadConfig, type GatewayConfig } from '../src/config';
import type { JwkKey } from '../src/middleware/auth';
import type { FetchImpl } from '../src/routes/proxy';

function signRs256Jwt(
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid: string = 'test-key-1'
): string {
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const encodedHeader = Buffer.from(JSON.stringify(header)).toString('base64url');
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signature = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey);
  return `${signingInput}.${signature.toString('base64url')}`;
}

function makeTestConfig(overrides: Partial<GatewayConfig> = {}): GatewayConfig {
  return {
    nodeEnv: 'test',
    port: 0,
    firebaseProjectId: 'gdg-ticket-test',
    allowDemoTokens: false,
    requireAuthOnReads: false,
    rateLimitWindowMs: 60_000,
    rateLimitMaxRequests: 5,
    upstreams: {
      searchUrl: 'http://search.internal',
      eventUrl: 'http://event.internal',
      eventPathPrefix: '/eventService',
      bookingUrl: 'http://booking.internal',
      bookingPathPrefix: '/api/bookings',
      timeoutMs: 2000,
    },
    gatewaySharedSecret: 'super-secret-gateway-key',
    corsOrigins: ['http://localhost:3000'],
    ...overrides,
  };
}

describe('Ticket Gateway', () => {
  let publicJwk: JwkKey;
  let privateKey: crypto.KeyObject;

  before(() => {
    const pair = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    privateKey = pair.privateKey;
    const exported = pair.publicKey.export({ format: 'jwk' }) as JwkKey;
    publicJwk = { ...exported, kid: 'test-key-1', alg: 'RS256', use: 'sig' };
  });

  it('rejects insecure demo tokens or missing project ID in production config', () => {
    assert.throws(
      () =>
        loadConfig({
          NODE_ENV: 'production',
          ALLOW_DEMO_TOKENS: 'true',
          FIREBASE_PROJECT_ID: 'proj-1',
        }),
      /ALLOW_DEMO_TOKENS/
    );

    assert.throws(
      () =>
        loadConfig({
          NODE_ENV: 'production',
          ALLOW_DEMO_TOKENS: 'false',
          FIREBASE_PROJECT_ID: '',
        }),
      /FIREBASE_PROJECT_ID/
    );
  });

  it('serves /health and /hello for Week 1 smoke verification', async () => {
    const app = createApp({ config: makeTestConfig() });
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const helloRes = await fetch(`http://127.0.0.1:${port}/hello`);
      assert.equal(helloRes.status, 200);
      const helloBody = (await helloRes.json()) as { service: string; authConfigured: boolean };
      assert.equal(helloBody.service, 'ticket-gateway');
      assert.equal(helloBody.authConfigured, true);

      const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
      assert.equal(healthRes.status, 200);
      const healthBody = (await healthRes.json()) as { status: string };
      assert.equal(healthBody.status, 'ok');
    } finally {
      server.close();
    }
  });

  it('handles CORS preflight for allowed frontend origin', async () => {
    const app = createApp({ config: makeTestConfig() });
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/v1/search`, {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:3000' },
      });
      assert.equal(res.status, 204);
      assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:3000');
      assert.match(res.headers.get('access-control-allow-headers') ?? '', /Authorization/);
    } finally {
      server.close();
    }
  });

  it('enforces Firebase RS256 Bearer auth on /bookings/* and injects trusted headers', async () => {
    let capturedUrl = '';
    let capturedHeaders: Headers | undefined;
    let capturedBody = '';

    const mockFetch: FetchImpl = async (input, init) => {
      capturedUrl = String(input);
      capturedHeaders = new Headers(init?.headers);
      capturedBody = typeof init?.body === 'string' ? init.body : '';
      return new Response(JSON.stringify({ attemptToken: 'tok-123' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    };

    const nowSec = 1_800_000_000;
    const app = createApp({
      config: makeTestConfig(),
      jwksFetcher: async () => ({ keys: [publicJwk], maxAgeSeconds: 300 }),
      fetchImpl: mockFetch,
      nowSeconds: () => nowSec,
    });

    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;

      // 1. Missing token -> 401
      const noAuthRes = await fetch(`http://127.0.0.1:${port}/bookings/history`);
      assert.equal(noAuthRes.status, 401);

      // 2. Expired token -> 401
      const expiredToken = signRs256Jwt(
        {
          iss: 'https://securetoken.google.com/gdg-ticket-test',
          aud: 'gdg-ticket-test',
          sub: 'firebase-uid-1',
          iat: nowSec - 4000,
          exp: nowSec - 10,
        },
        privateKey
      );
      const expiredRes = await fetch(`http://127.0.0.1:${port}/bookings/history`, {
        headers: { Authorization: `Bearer ${expiredToken}` },
      });
      assert.equal(expiredRes.status, 401);

      // 3. Valid token -> forwards with verified x-user-id & x-gateway-secret (ignoring spoofed ones)
      const validToken = signRs256Jwt(
        {
          iss: 'https://securetoken.google.com/gdg-ticket-test',
          aud: 'gdg-ticket-test',
          sub: 'firebase-uid-1',
          email: 'lead@gdg.dev',
          iat: nowSec - 60,
          exp: nowSec + 3600,
        },
        privateKey
      );
      const okRes = await fetch(`http://127.0.0.1:${port}/bookings/lock-seat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${validToken}`,
          'x-user-id': 'spoofed-attacker',
          'x-gateway-secret': 'spoofed-secret',
        },
        body: JSON.stringify({ eventId: 'evt-1', seatIds: ['A1'] }),
      });

      assert.equal(okRes.status, 201);
      assert.equal(capturedUrl, 'http://booking.internal/api/bookings/lock-seat');
      assert.equal(capturedHeaders?.get('x-user-id'), 'firebase-uid-1');
      assert.equal(capturedHeaders?.get('x-gateway-secret'), 'super-secret-gateway-key');
      assert.equal(JSON.parse(capturedBody).eventId, 'evt-1');
    } finally {
      server.close();
    }
  });

  it('rewrites /events/:id to /eventService/:id and returns 503 when upstream is down', async () => {
    const requestedUrls: string[] = [];
    const mockFetch: FetchImpl = async (input) => {
      const url = String(input);
      requestedUrls.push(url);
      if (url.startsWith('http://event.internal')) {
        return new Response(JSON.stringify({ id: 'evt-42', name: 'Live Show' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      throw new Error('ECONNREFUSED');
    };

    const app = createApp({
      config: makeTestConfig(),
      fetchImpl: mockFetch,
    });
    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;

      const eventRes = await fetch(`http://127.0.0.1:${port}/events/evt-42`);
      assert.equal(eventRes.status, 200);
      assert.equal(requestedUrls[0], 'http://event.internal/eventService/evt-42');

      // Invalid token on optional-auth route should still return 401
      const badTokenSearch = await fetch(`http://127.0.0.1:${port}/v1/search?q=jazz`, {
        headers: { Authorization: 'Bearer not-a-jwt' },
      });
      assert.equal(badTokenSearch.status, 401);

      // Unreachable search service -> 503 ApiErrorShape
      const downSearch = await fetch(`http://127.0.0.1:${port}/v1/search?q=jazz`);
      assert.equal(downSearch.status, 503);
      const errBody = (await downSearch.json()) as { status: number; error: string };
      assert.equal(errBody.status, 503);
      assert.equal(errBody.error, 'Service Unavailable');
    } finally {
      server.close();
    }
  });

  it('enforces sliding-window rate limit and returns 429 Too Many Requests', async () => {
    let fakeNow = 1_000_000;
    const mockFetch: FetchImpl = async () =>
      new Response(JSON.stringify({ eventIds: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });

    const app = createApp({
      config: makeTestConfig({ rateLimitMaxRequests: 2, rateLimitWindowMs: 10_000 }),
      fetchImpl: mockFetch,
      nowMs: () => fakeNow,
    });

    const server = app.listen(0);
    try {
      const { port } = server.address() as AddressInfo;
      const r1 = await fetch(`http://127.0.0.1:${port}/v1/search?q=a`);
      const r2 = await fetch(`http://127.0.0.1:${port}/v1/search?q=b`);
      const r3 = await fetch(`http://127.0.0.1:${port}/v1/search?q=c`);

      assert.equal(r1.status, 200);
      assert.equal(r1.headers.get('x-ratelimit-remaining'), '1');
      assert.equal(r2.status, 200);
      assert.equal(r2.headers.get('x-ratelimit-remaining'), '0');
      assert.equal(r3.status, 429);
      assert.ok(Number(r3.headers.get('retry-after')) >= 1);

      // Advance past window -> allowed again
      fakeNow += 11_000;
      const r4 = await fetch(`http://127.0.0.1:${port}/v1/search?q=d`);
      assert.equal(r4.status, 200);
    } finally {
      server.close();
    }
  });

  after(() => {
    // Ensure clean exit
  });
});
