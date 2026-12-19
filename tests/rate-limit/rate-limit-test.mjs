import { performance } from 'node:perf_hooks';

function parsePositiveInt(raw, fallback) {
  const parsed = Number.parseInt(raw ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveTargetUrl() {
  const baseUrl = (process.env.BASE_URL || 'http://localhost:8081').replace(/\/+$/, '');
  const rawTarget = (process.env.TARGET_URL || '/v1/search?q=test').trim();
  if (/^https?:\/\//i.test(rawTarget)) {
    return rawTarget;
  }
  const path = rawTarget.startsWith('/') ? rawTarget : `/${rawTarget}`;
  return `${baseUrl}${path}`;
}

function percentile(sortedValues, p) {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(sortedValues.length - 1, Math.ceil((p / 100) * sortedValues.length) - 1);
  return sortedValues[idx];
}

async function run() {
  const targetUrl = resolveTargetUrl();
  const authToken = (process.env.AUTH_TOKEN || '').trim();
  const requestCount = parsePositiveInt(process.env.REQUEST_COUNT, 50);
  const concurrency = Math.min(requestCount, parsePositiveInt(process.env.CONCURRENCY, 10));
  const timeoutMs = parsePositiveInt(process.env.REQUEST_TIMEOUT_MS, 10000);

  const headers = { Accept: 'application/json' };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const statusCounts = new Map();
  const latencies = [];
  let errorCount = 0;
  let nextIndex = 0;

  async function sendRequest() {
    const start = performance.now();
    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      await response.arrayBuffer().catch(() => {});
      const elapsed = performance.now() - start;
      latencies.push(elapsed);
      statusCounts.set(response.status, (statusCounts.get(response.status) || 0) + 1);
    } catch {
      const elapsed = performance.now() - start;
      latencies.push(elapsed);
      errorCount += 1;
    }
  }

  async function worker() {
    while (nextIndex < requestCount) {
      nextIndex += 1;
      await sendRequest();
    }
  }

  const suiteStart = performance.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalMs = performance.now() - suiteStart;

  latencies.sort((a, b) => a - b);
  const p95Ms = percentile(latencies, 95);

  const okCount = statusCounts.get(200) || 0;
  const rateLimitedCount = statusCounts.get(429) || 0;
  const unauthorizedCount = statusCounts.get(401) || 0;

  const extraStatuses = Array.from(statusCounts.entries())
    .filter(([code]) => code !== 200 && code !== 429 && code !== 401)
    .sort(([a], [b]) => a - b);

  console.log('=== API Gateway Rate-Limit QA Test ===');
  console.log(`Target URL  : ${targetUrl}`);
  console.log(`Requests    : ${requestCount} (concurrency: ${concurrency})`);
  console.log(`Auth Header : ${authToken ? 'Bearer <provided>' : 'none'}`);
  console.log(`Total Time  : ${totalMs.toFixed(0)} ms`);
  console.log('');
  console.log('Status Histogram:');
  console.log(`  200 OK                : ${okCount}`);
  console.log(`  429 Too Many Requests : ${rateLimitedCount}`);
  console.log(`  401 Unauthorized      : ${unauthorizedCount}`);
  for (const [code, count] of extraStatuses) {
    console.log(`  ${String(code).padEnd(21, ' ')} : ${count}`);
  }
  console.log(`  Network/Timeout Errors: ${errorCount}`);
  console.log(`  p95 Latency           : ${p95Ms.toFixed(1)} ms`);
  console.log('');

  if (rateLimitedCount > 0) {
    console.log(
      `PASS: Rate limiting triggered (${rateLimitedCount}/${requestCount} responses returned 429 Too Many Requests).`
    );
    process.exitCode = 0;
    return;
  }

  console.error(
    `FAIL: Rate limiting did not trigger (0/${requestCount} responses returned 429 Too Many Requests).`
  );
  process.exitCode = 1;
}

run().catch((err) => {
  console.error(`FAIL: Unexpected execution error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
