/**
 * Safe Read-Only API Benchmark for LexiTag Backend
 * - ZERO database writes / NO TRUNCATE / safe to run against running Docker server.
 * - Usage:
 *     node back-end/tests/perf/api-benchmark.mjs
 *   Optional env vars:
 *     API_BASE=http://localhost:3000/api/v1
 *     BENCH_EMAIL=admin@lexitag.com
 *     BENCH_PASSWORD=...
 *     REQUESTS=30
 *     CONCURRENCY=5
 */

const API_BASE = process.env.API_BASE || 'http://localhost:3000/api/v1';
const EMAIL = process.env.BENCH_EMAIL || '';
const PASSWORD = process.env.BENCH_PASSWORD || '';
const REQUESTS_PER_ENDPOINT = Number(process.env.REQUESTS || 30);
const CONCURRENCY = Number(process.env.CONCURRENCY || 5);

if (!EMAIL || !PASSWORD) {
  console.error('Missing BENCH_EMAIL or BENCH_PASSWORD environment variable.');
  process.exit(1);
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

function summarize(name, latencies, errors, totalMs) {
  const sorted = [...latencies].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const avg = sorted.length > 0 ? sum / sorted.length : 0;
  const rps = totalMs > 0 ? ((latencies.length + errors) / totalMs) * 1000 : 0;
  return {
    endpoint: name,
    ok: latencies.length,
    err: errors,
    avgMs: Number(avg.toFixed(1)),
    minMs: Number((sorted[0] ?? 0).toFixed(1)),
    p50Ms: Number(percentile(sorted, 50).toFixed(1)),
    p95Ms: Number(percentile(sorted, 95).toFixed(1)),
    maxMs: Number((sorted[sorted.length - 1] ?? 0).toFixed(1)),
    rps: Number(rps.toFixed(1)),
  };
}

async function login() {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) {
    throw new Error(`Login failed (${res.status}): ${await res.text()}`);
  }
  const json = await res.json();
  const token = json?.data?.accessToken || json?.accessToken;
  const role = json?.data?.user?.role || json?.user?.role || 'user';
  if (!token) throw new Error('No accessToken returned from /auth/login');
  return { token, role };
}

async function benchmarkEndpoint(name, path, token) {
  const latencies = [];
  let errors = 0;
  let nextIdx = 0;

  // 1 warm-up call (excluded from stats)
  await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then((r) => r.arrayBuffer()).catch(() => {});

  const startAll = performance.now();
  const workers = Array.from({ length: Math.min(CONCURRENCY, REQUESTS_PER_ENDPOINT) }, async () => {
    while (nextIdx < REQUESTS_PER_ENDPOINT) {
      nextIdx += 1;
      const t0 = performance.now();
      try {
        const res = await fetch(`${API_BASE}${path}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        await res.arrayBuffer();
        const elapsed = performance.now() - t0;
        if (res.ok) {
          latencies.push(elapsed);
        } else {
          errors += 1;
        }
      } catch {
        errors += 1;
      }
    }
  });
  await Promise.all(workers);
  const totalMs = performance.now() - startAll;
  return summarize(name, latencies, errors, totalMs);
}

async function main() {
  console.log(`\n=== LexiTag Safe Read-Only API Benchmark ===`);
  console.log(`Target: ${API_BASE}`);
  console.log(`Load:   ${REQUESTS_PER_ENDPOINT} req/endpoint | concurrency=${CONCURRENCY}\n`);

  const { token, role } = await login();
  console.log(`Authenticated as ${EMAIL} (role=${role})\n`);

  const endpoints = [
    ['GET /users/me', '/users/me'],
    ['GET /learning/lessons', '/learning/lessons'],
    ['GET /learning/history', '/learning/history'],
    ['GET /pronunciation/progress', '/pronunciation/progress'],
    ['GET /pos-practice/filters', '/pos-practice/filters'],
    ['GET /reviews/due', '/reviews/due'],
    ['GET /stats/overview', '/stats/overview'],
    ['GET /stats/leaderboard', '/stats/leaderboard'],
  ];

  if (role === 'admin') {
    const today = new Date().toISOString().slice(0, 10);
    const from = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    endpoints.push(
      ['GET /admin/stats', '/admin/stats'],
      ['GET /admin/reports/analytics (30d)', `/admin/reports/analytics?from=${from}&to=${today}`],
      ['GET /admin/users', '/admin/users'],
      ['GET /admin/audit-logs', '/admin/audit-logs'],
    );
  }

  const results = [];
  for (const [label, path] of endpoints) {
    const row = await benchmarkEndpoint(label, path, token);
    results.push(row);
  }

  console.table(results);

  const totalOk = results.reduce((s, r) => s + r.ok, 0);
  const totalErr = results.reduce((s, r) => s + r.err, 0);
  const maxP95 = Math.max(...results.map((r) => r.p95Ms));
  console.log(`Summary: ${totalOk} OK, ${totalErr} ERR | worst p95 = ${maxP95} ms`);

  if (totalErr > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('Benchmark failed:', err.message);
  process.exit(1);
});
