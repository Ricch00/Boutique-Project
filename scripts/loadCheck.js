const { performance } = require('node:perf_hooks');

const requestCount = 100;
const concurrency = 5;
const endpoint = new URL(
  process.env.LOAD_TEST_URL || 'http://127.0.0.1:5000/api/health'
);
const loopbackHosts = new Set(['127.0.0.1', 'localhost', '::1']);

if (
  endpoint.protocol !== 'http:' ||
  !loopbackHosts.has(endpoint.hostname) ||
  endpoint.pathname !== '/api/health' ||
  endpoint.search ||
  endpoint.hash
) {
  throw new Error(
    'Load check only supports the local /api/health endpoint; no remote targets are allowed.'
  );
}

async function runLoadCheck() {
  const durations = [];
  const failures = [];
  let successfulResponses = 0;
  let attemptedRequests = 0;
  let nextRequest = 0;
  let rateLimited = false;
  const start = performance.now();

  async function worker() {
    while (true) {
      if (rateLimited) return;
      const requestNumber = nextRequest;
      nextRequest += 1;
      if (requestNumber >= requestCount) return;

      const requestStart = performance.now();
      attemptedRequests += 1;
      try {
        const response = await fetch(endpoint, {
          signal: AbortSignal.timeout(5000)
        });
        if (response.status === 429) {
          rateLimited = true;
          failures.push('HTTP 429 (rate limited)');
        } else if (!response.ok) {
          failures.push(`HTTP ${response.status}`);
        } else {
          successfulResponses += 1;
        }
        await response.body?.cancel();
      } catch (error) {
        failures.push(error.message);
      } finally {
        durations.push(performance.now() - requestStart);
      }
    }
  }

  await Promise.all(
    Array.from({ length: concurrency }, () => worker())
  );
  const elapsedMs = performance.now() - start;
  durations.sort((left, right) => left - right);

  const percentile = (fraction) =>
    durations[Math.min(
      durations.length - 1,
      Math.ceil(durations.length * fraction) - 1
    )];

  console.log(`Local health load check: ${attemptedRequests}/${requestCount} requests attempted, ${concurrency} concurrent.`);
  console.log(`Elapsed: ${elapsedMs.toFixed(1)} ms`);
  console.log(`Successful responses: ${successfulResponses}`);
  console.log(`Success throughput: ${(successfulResponses / (elapsedMs / 1000)).toFixed(1)} requests/sec`);
  if (durations.length) {
    console.log(`Latency p50/p95: ${percentile(0.5).toFixed(1)} / ${percentile(0.95).toFixed(1)} ms`);
  }
  console.log(`Failures: ${failures.length}`);
  if (rateLimited) {
    console.error('Load check is invalid because the API rate limiter returned HTTP 429.');
    process.exitCode = 1;
  }

  if (failures.length) {
    console.error('First failure:', failures[0]);
    process.exitCode = 1;
  }
}

runLoadCheck().catch((error) => {
  console.error('Local health load check failed:', error.message);
  process.exitCode = 1;
});
