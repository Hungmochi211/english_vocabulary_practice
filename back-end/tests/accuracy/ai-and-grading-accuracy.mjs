/**
 * Accuracy Evaluation Suite for LexiTag
 * 1. Offline Deterministic Accuracy: Topic Reflex / Speaking Word-Matcher
 *    (mirrors the front-end lenient speech evaluation rules: >= 75% word match).
 * 2. Live AI Accuracy (optional / enabled by default when API is reachable):
 *    Vietnamese Phonetic Lookup (`POST /api/v1/ai-chat/phonetic-lookup`)
 *    - Tests real words + nonsense rejection cases.
 *    - Measures Top-1, Top-3, Top-5, Rejection Accuracy, and avg latency.
 *
 * Usage:
 *   node back-end/tests/accuracy/ai-and-grading-accuracy.mjs
 * Optional env:
 *   SKIP_AI=1         (run only offline deterministic checks)
 *   API_BASE=http://localhost:3000/api/v1
 *   BENCH_EMAIL=admin@lexitag.com
 *   BENCH_PASSWORD=...
 */

const API_BASE = process.env.API_BASE || 'http://localhost:3000/api/v1';
const EMAIL = process.env.BENCH_EMAIL || '';
const PASSWORD = process.env.BENCH_PASSWORD || '';
const SKIP_AI = process.env.SKIP_AI === '1';

if (!SKIP_AI && (!EMAIL || !PASSWORD)) {
  console.error('Missing BENCH_EMAIL or BENCH_PASSWORD (or set SKIP_AI=1 for offline-only checks).');
  process.exit(1);
}

// --- 1. Offline Speaking / Topic Reflex Accuracy -----------------------------

function normalizeWords(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i += 1) dp[i][0] = i;
  for (let j = 0; j <= n; j += 1) dp[0][j] = j;
  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function isWordFuzzyMatch(target, spoken) {
  if (target === spoken) return true;
  if (target.length >= 4 && spoken.length >= 4 && levenshtein(target, spoken) <= 1) return true;
  if (target.length >= 6 && levenshtein(target, spoken) <= 2) return true;
  return false;
}

function evaluateSpeakingMatch(expectedSentence, spokenSentence, threshold = 0.75) {
  const targetWords = normalizeWords(expectedSentence);
  const spokenWords = normalizeWords(spokenSentence);
  if (targetWords.length === 0) return { pass: false, ratio: 0 };

  const used = new Set();
  let matched = 0;
  for (const tw of targetWords) {
    const idx = spokenWords.findIndex((sw, i) => !used.has(i) && isWordFuzzyMatch(tw, sw));
    if (idx !== -1) {
      used.add(idx);
      matched += 1;
    }
  }
  const ratio = matched / targetWords.length;
  return { pass: ratio >= threshold, ratio };
}

const SPEAKING_CASES = [
  // Expected PASS (true positives)
  { expected: 'Because I am tired.', spoken: 'Because I am tired', expectPass: true, tag: 'exact' },
  { expected: 'I usually go to work on Monday.', spoken: 'I usually go to work on Monday', expectPass: true, tag: 'exact' },
  { expected: 'I usually go to work on Monday.', spoken: 'I usully go to work on Monday', expectPass: true, tag: 'minor-typo' },
  { expected: 'I usually go to work on Monday.', spoken: 'I usually go work Monday', expectPass: true, tag: 'partial-71pct-Wait' },
  { expected: 'She cleans her bedroom every Monday.', spoken: 'She cleans her bedrom every Monday', expectPass: true, tag: 'fuzzy-1char' },
  { expected: 'It is on the second floor.', spoken: 'It is on the second flor', expectPass: true, tag: 'fuzzy-1char' },
  { expected: 'I like listening to music.', spoken: 'I like listenin to music', expectPass: true, tag: 'fuzzy-1char' },
  { expected: 'Yes, I have a big family.', spoken: 'yes I have a big famly', expectPass: true, tag: 'fuzzy-1char' },
  { expected: 'My birthday is in April.', spoken: 'My birthday is in Aprl', expectPass: true, tag: 'fuzzy-1char' },
  { expected: 'We are going to the market.', spoken: 'We are going to the markit', expectPass: true, tag: 'fuzzy-1char' },

  // Expected FAIL (true negatives)
  { expected: 'Because I am tired.', spoken: 'It is a big table', expectPass: false, tag: 'wrong-answer' },
  { expected: 'I usually go to work on Monday.', spoken: 'I eat apples at night', expectPass: false, tag: 'unrelated' },
  { expected: 'She cleans her bedroom every Monday.', spoken: 'He drives a red car', expectPass: false, tag: 'unrelated' },
  { expected: 'My birthday is in April.', spoken: 'Monday', expectPass: false, tag: 'too-short' },
  { expected: 'We are going to the market.', spoken: '', expectPass: false, tag: 'empty' },
  { expected: 'Yes, I have a big family.', spoken: 'No, I do not know', expectPass: false, tag: 'opposite' },
];

// Adjust known 5/7 = 71.4% case strictly against 0.75 threshold
SPEAKING_CASES[3].expectPass = false;

function runOfflineSpeakingAccuracy() {
  let tp = 0;
  let tn = 0;
  let fp = 0;
  let fn = 0;
  const failures = [];

  for (const c of SPEAKING_CASES) {
    const res = evaluateSpeakingMatch(c.expected, c.spoken, 0.75);
    if (c.expectPass && res.pass) tp += 1;
    else if (!c.expectPass && !res.pass) tn += 1;
    else if (!c.expectPass && res.pass) {
      fp += 1;
      failures.push({ ...c, ratio: Number(res.ratio.toFixed(2)), got: 'PASS' });
    } else {
      fn += 1;
      failures.push({ ...c, ratio: Number(res.ratio.toFixed(2)), got: 'FAIL' });
    }
  }

  const total = SPEAKING_CASES.length;
  const accuracy = ((tp + tn) / total) * 100;
  const precision = tp + fp > 0 ? (tp / (tp + fp)) * 100 : 0;
  const recall = tp + fn > 0 ? (tp / (tp + fn)) * 100 : 0;

  console.log('\n=== [1] Offline Speaking / Reflex Word-Matcher Accuracy ===');
  console.log(`Cases: ${total} | TP=${tp} TN=${tn} FP=${fp} FN=${fn}`);
  console.log(
    `Accuracy: ${accuracy.toFixed(1)}% | Precision: ${precision.toFixed(1)}% | Recall: ${recall.toFixed(1)}%`,
  );
  if (failures.length > 0) {
    console.table(failures);
  }
  return { total, accuracy, fp, fn };
}

// --- 2. Live AI Vietnamese Phonetic Lookup Accuracy -------------------------

const PHONETIC_CASES = [
  { query: 'vi zít', expected: ['visit'] },
  { query: 'hép pi', expected: ['happy'] },
  { query: 'bút', expected: ['book', 'boot', 'but'] },
  { query: 'tây bồ', expected: ['table'] },
  { query: 'i xơ ly', expected: ['easily'] },
  // Nonsense rejection cases (expected empty results)
  { query: 'xzqj998811', expected: [] },
  { query: '123456789', expected: [] },
];

async function login() {
  const res = await fetch(`${API_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Login failed (${res.status})`);
  const json = await res.json();
  return json?.data?.accessToken || json?.accessToken;
}

async function runLivePhoneticAccuracy() {
  console.log('\n=== [2] Live AI Vietnamese Phonetic Lookup Accuracy ===');
  const token = await login();

  let wordCases = 0;
  let top1 = 0;
  let top3 = 0;
  let top5 = 0;
  let rejectCases = 0;
  let rejectOk = 0;
  const latencies = [];
  const details = [];

  for (const c of PHONETIC_CASES) {
    const t0 = performance.now();
    const res = await fetch(`${API_BASE}/ai-chat/phonetic-lookup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ query: c.query }),
    });
    const ms = Math.round(performance.now() - t0);
    latencies.push(ms);

    if (!res.ok) {
      details.push({
        query: c.query,
        expected: c.expected.join('/') || '(empty)',
        got: `HTTP ${res.status}`,
        hit: 'ERR',
        ms,
      });
      if (c.expected.length === 0) rejectCases += 1;
      else wordCases += 1;
      continue;
    }

    const json = await res.json();
    const rawItems = json?.data?.results || json?.results || json?.data?.candidates || json?.candidates || [];
    const candidates = rawItems.map((x) => String(x.word || '').toLowerCase());

    if (c.expected.length === 0) {
      rejectCases += 1;
      const ok = candidates.length === 0;
      if (ok) rejectOk += 1;
      details.push({
        query: c.query,
        expected: '(empty)',
        got: candidates.slice(0, 3).join(', ') || '(empty)',
        hit: ok ? 'PASS' : 'FAIL',
        ms,
      });
    } else {
      wordCases += 1;
      const matchIdx = candidates.findIndex((w) => c.expected.includes(w));
      if (matchIdx === 0) top1 += 1;
      if (matchIdx >= 0 && matchIdx < 3) top3 += 1;
      if (matchIdx >= 0 && matchIdx < 5) top5 += 1;
      details.push({
        query: c.query,
        expected: c.expected.join('/'),
        got: candidates.slice(0, 3).join(', ') || '(empty)',
        hit: matchIdx === -1 ? 'MISS' : `Top-${matchIdx + 1}`,
        ms,
      });
    }
  }

  console.table(details);
  const avgMs =
    latencies.length > 0
      ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
      : 0;
  console.log(
    `Top-1: ${top1}/${wordCases} (${((top1 / wordCases) * 100).toFixed(1)}%) | ` +
      `Top-3: ${top3}/${wordCases} (${((top3 / wordCases) * 100).toFixed(1)}%) | ` +
      `Top-5: ${top5}/${wordCases} (${((top5 / wordCases) * 100).toFixed(1)}%) | ` +
      `Rejection: ${rejectOk}/${rejectCases} (${((rejectOk / rejectCases) * 100).toFixed(1)}%) | ` +
      `Avg latency: ${avgMs} ms`,
  );
}

async function main() {
  runOfflineSpeakingAccuracy();
  if (!SKIP_AI) {
    await runLivePhoneticAccuracy();
  } else {
    console.log('\n[2] Skipped live AI phonetic lookup (SKIP_AI=1)');
  }
}

main().catch((err) => {
  console.error('Accuracy suite failed:', err.message);
  process.exit(1);
});
