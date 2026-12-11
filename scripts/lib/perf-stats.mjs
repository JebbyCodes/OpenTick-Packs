// Small, dependency-free statistics for the performance check (scripts/perf.mjs). Pure functions, so they are tested without a browser (test/perf-stats.test.mjs).
//
// Why these and not a plain average: a shared machine has slow moments. A median is not moved by one slow run, and "was it over the limit in MOST runs?" is a
// better question than "was the average over the limit?". A single sample that is over a limit is never enough to call a pack heavy when the others are not.

export const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;

export function quantile(values, q) {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b), n = s.length;
  if (!n) return 0;
  const pos = (n - 1) * Math.min(1, Math.max(0, q)), lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
export const median = values => quantile(values, 0.5);
// median absolute deviation: the "typical wobble" around the median, again not moved by one outlier
export const mad = values => { const m = median(values); return median(values.filter(Number.isFinite).map(x => Math.abs(x - m))); };

// { n, median, min, max, q1, q3, iqr, mad }: what a list of repeated measurements looked like
export function summarize(values) {
  const v = values.filter(Number.isFinite);
  if (!v.length) return { n: 0, median: 0, min: 0, max: 0, q1: 0, q3: 0, iqr: 0, mad: 0 };
  const q1 = quantile(v, 0.25), q3 = quantile(v, 0.75);
  return { n: v.length, median: median(v), min: Math.min(...v), max: Math.max(...v), q1, q3, iqr: q3 - q1, mad: mad(v) };
}

// The order in which two things (A: the app without the pack, B: the app with it) are measured, run after run: A B, B A, A B, …
// A browser gets a little faster or slower as it warms up; taking turns to go first cancels that out instead of always charging it to the same side.
export const pairOrder = (i, offset = 0) => ((i + offset) % 2 === 0 ? ['base', 'pack'] : ['pack', 'base']);
// the items in a different order each round (a rotation), so none is always first (the first thing drawn in a page pays for warming it up)
export const rotate = (list, i) => { if (!list.length) return []; const k = ((i % list.length) + list.length) % list.length; return [...list.slice(k), ...list.slice(0, k)]; };

// how many of the values are over a limit, and is that "most of them"? (at least `share` of them; one run alone is not "most" unless it is the only run)
export function overCount(values, limit) { return values.filter(v => v > limit).length; }
export function mostlyOver(values, limit, share = 0.75) { const n = values.length; return n > 0 && overCount(values, limit) >= Math.ceil(n * share - 1e-9); }

// Judge repeated measurements against a budget { warn, fail }.
//   ok            the typical value is within the warn level
//   warn          the typical value is over the warn level ("take a look"; never fails anything)
//   fail          the typical value is over the fail level AND most runs agree (a heavy pack, not a slow moment)
//   inconclusive  the typical value is over the fail level but the runs do not agree, so the machine, not the pack, may be the reason; or there is nothing to judge
// `value` is the median, and the numbers behind it are returned so the report can show how steady it was.
// `estimate`: the figure to judge when it is not simply the median of the samples (start-up uses the lower quartile of each side, see perf.mjs); the samples are then
// only what "most runs agree" is counted on. A limit is crossed only when the figure is over it AND most of the runs are: a ⚠️ needs three runs in five (more than
// half), a ❌ three in four. One slow moment on a shared machine is neither.
export function judge(samples, budget, { floorAtZero = false, estimate = null } = {}) {
  const v = samples.filter(Number.isFinite);
  if (!v.length) return { status: 'inconclusive', value: 0, n: 0, reason: 'no measurement was made', spread: 0, over: 0 };
  const sum = summarize(v), raw = Number.isFinite(estimate) ? estimate : sum.median, value = floorAtZero ? Math.max(0, raw) : raw, over = overCount(v, budget.fail);
  const base = { value, raw, n: sum.n, spread: sum.mad, min: sum.min, max: sum.max, over };
  if (value > budget.fail) return mostlyOver(v, budget.fail) ? { ...base, status: 'fail' } : { ...base, status: 'inconclusive', reason: `the typical value is over the limit, but only ${over} of ${sum.n} runs were, so the machine may have been the cause` };
  if (value > budget.warn) return mostlyOver(v, budget.warn, 0.6) ? { ...base, status: 'warn' } : { ...base, status: 'ok', isolated: true };
  return { ...base, status: 'ok' };
}

// severity order when several verdicts have to become one: a proven failure beats "could not tell", which beats a warning
const RANK = { ok: 0, warn: 1, inconclusive: 2, fail: 3 };
export const worstOf = (...list) => list.flat().reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'ok');
