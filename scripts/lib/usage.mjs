// The address of the usage service (usage/worker.mjs), as the library publishes it in index.json ("usage"). Same rule as OpenTick's own check (src/js/packstats.js):
// https, no login, no query, no fragment; anything else is not an address. '' means "no usage service": the website shows no figures and OpenTick sends nothing.
export function usageUrl(raw) {
  if (typeof raw !== 'string' || raw.length > 200) return '';
  let x; try { x = new URL(raw); } catch (e) { return ''; }
  if (x.protocol !== 'https:' || x.username || x.password || x.search || x.hash || !x.hostname.includes('.')) return '';
  return (x.origin + x.pathname).replace(/\/+$/, '');
}
// what to publish: the address from USAGE_URL (an Actions variable, see MAINTAINING.md), or nothing. A value that is set but is not a good address stops the build
// instead of quietly publishing without figures.
export function usageFromEnv(env = process.env) {
  const raw = (env.USAGE_URL || '').trim(); if (!raw) return '';
  const u = usageUrl(raw); if (!u) throw new Error('USAGE_URL must be an https address with no login, query or fragment (for example https://opentick-usage.example.workers.dev). Leave it empty to publish without usage figures.');
  return u;
}
