// The browser side of the performance check: one fresh browser profile per measurement, the processor slowed down, and the numbers read the same way every time.
//
// WHAT IS MEASURED (the words used in the report and in perf.json mean exactly this):
//
//   CPU (ms)       Main-thread busy time of the page, from the browser's own counter (DevTools "Performance.getMetrics" → TaskDuration): the time the page's main
//                  thread spent running tasks (JavaScript, style, layout, painting and garbage collection ON that thread) since the page began to load, while the
//                  processor is slowed down by the throttle factor (4× by default). It is therefore "ms on a processor N times slower", not ms of this machine's CPU,
//                  and it does not include other threads or processes (the compositor, the GPU, workers, the browser itself).
//   Start-up cost  CPU(ms) of the app WITH the pack minus CPU(ms) of the same app WITHOUT it, read after the page has settled (see settle()), in pairs measured
//                  one right after the other, taking turns to go first.
//   Memory (MB)    The page's JavaScript heap in use (DevTools "JSHeapUsedSize") after two forced garbage collections: only objects the page can still reach. It is
//                  not the whole process: DOM nodes in native memory, images, fonts and GPU memory are not in it. The report gives the difference with and without the pack.
//   Render (ms)    From calling the app's render() until the browser has had a frame in which the result can be shown: it includes the JavaScript, the style and layout
//                  work and the wait for the next two animation frames (the second runs only after the first has been produced), so it is the time a person waits, not
//                  just the time JavaScript ran. The time the same two frames take when NOTHING is drawn (the display's rhythm, about 33 ms, measured in the same page,
//                  see calibrate()) is taken off, so a figure is the cost of the drawing and not of a screen's refresh rate. "Script" is the JavaScript part alone,
//                  kept in perf.json to show where the time went.
//   Elements       The number of elements in the page's document after drawing.
import { createRequire } from 'node:module';

export const VIEWPORTS = {
  desktop: { label: 'Desktop', width: 1280, height: 800, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  mobile: { label: 'Phone', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
// Console messages the browser writes by itself because nobody is using the page (no tap yet, nothing to hear): not the app's and not a pack's. The app asks a
// phone to vibrate when a reminder is due; Chromium refuses until the page has been tapped, and logs that refusal as an error.
const AUTOMATION_NOISE = /net::ERR_(FAILED|BLOCKED|INTERNET)|Blocked call to navigator\.vibrate/;
export const viewportList = names => (names || Object.keys(VIEWPORTS)).filter(n => VIEWPORTS[n]);

export const playwright = () => createRequire(import.meta.url)('playwright');
export async function launch(chromium = playwright().chromium) {
  const args = typeof process.getuid === 'function' && process.getuid() === 0 ? ['--no-sandbox'] : [];
  return chromium.launch({ args });
}

// Runs in the page before the app does: a long-task recorder and the helper that times a draw until the frame is on screen.
function pageHelpers() {
  window.__lt = [];
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(e.duration); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* not available */ }
  const frames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))));
  window.__perf = {
    frames, floor: 0,
    // fn() draws; the layout is forced so its cost is counted; then two frames are awaited. -> { scriptMs, layoutMs, rawMs, renderMs } (renderMs: rawMs less the floor)
    async render(fn) {
      const t0 = performance.now(); fn(); const t1 = performance.now();
      void document.body.offsetHeight; const t2 = performance.now(); // (reading a layout property makes the browser do the style and layout work now)
      const t3 = await frames();
      return { scriptMs: t1 - t0, layoutMs: t2 - t1, rawMs: t3 - t0, renderMs: Math.max(0, t3 - t0 - window.__perf.floor) };
    },
    // what two frames take with nothing to draw: the median of seven; call once the page has settled
    async calibrate() { window.__perf.floor = 0; const t = []; for (let i = 0; i < 7; i++) t.push((await window.__perf.render(() => {})).rawMs); t.sort((a, b) => a - b); window.__perf.floor = t[3]; return t[3]; },
  };
}

// One fresh browser profile: nothing saved, nothing cached, nothing allowed onto the internet. seed = [the storage key, the saved data] or null.
export async function open(browser, url, { viewport = 'desktop', throttle = 1, seed = null } = {}) {
  const vp = VIEWPORTS[viewport] || VIEWPORTS.desktop, found = { errors: [], external: [] };
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: vp.isMobile, hasTouch: vp.hasTouch, serviceWorkers: 'block' });
  try {
    if (seed && seed[1]) await ctx.addInitScript(([k, v]) => { try { if (!localStorage.getItem(k)) localStorage.setItem(k, v); } catch (e) { /* ignore */ } }, seed);
    await ctx.addInitScript(pageHelpers);
    await ctx.route('**/*', r => { const u = r.request().url(); if (/^(file|data|blob|about|chrome-extension):/i.test(u)) return r.continue(); found.external.push(u.slice(0, 120)); return r.abort(); });
    const page = await ctx.newPage();
    page.on('pageerror', e => found.errors.push('Error thrown: ' + String((e && e.message) || e).split('\n')[0]));
    page.on('console', m => { if (m.type() === 'error' && !AUTOMATION_NOISE.test(m.text())) found.errors.push('Console error: ' + m.text().slice(0, 200)); });
    const cdp = await ctx.newCDPSession(page); await cdp.send('Performance.enable'); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
    await page.goto(url); await page.waitForSelector('#main', { timeout: 60000 });
    return { ctx, page, cdp, found, viewport, throttle, close: () => ctx.close().catch(() => {}) };
  } catch (e) { await ctx.close().catch(() => {}); throw e; }
}

const counters = async h => Object.fromEntries((await h.cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));

// The app keeps working for a while after its first screen (it finishes starting up in the background). Measuring at a fixed time cuts through that work at a
// different point every run; so instead wait until the main thread has been quiet (at most `calm` ms busy in each of `need` windows in a row). The wait is the same
// rule for every page, with and without the pack. -> { settled, waitedMs }
export async function settle(h, { step = 150, calm = 12, need = 2, min = 400, max = 15000 } = {}) {
  const t0 = Date.now(); let prev = (await counters(h)).TaskDuration, quiet = 0;
  while (Date.now() - t0 < max) {
    await h.page.waitForTimeout(step); const now = (await counters(h)).TaskDuration, busy = (now - prev) * 1000; prev = now;
    quiet = busy <= calm ? quiet + 1 : 0;
    if (quiet >= need && Date.now() - t0 >= min) return { settled: true, waitedMs: Date.now() - t0 };
  }
  return { settled: false, waitedMs: Date.now() - t0 };
}

// CPU counters first (they must not include the garbage collection that follows), then the memory counters after the collection.
export async function readMetrics(h) {
  const m = await counters(h);
  try { await h.cdp.send('HeapProfiler.collectGarbage'); await h.cdp.send('HeapProfiler.collectGarbage'); } catch (e) { /* an older browser: the heap is then read without it */ }
  const g = await counters(h), long = await h.page.evaluate(() => window.__lt || []);
  return { cpuMs: (m.TaskDuration || 0) * 1000, scriptMs: (m.ScriptDuration || 0) * 1000, layoutMs: (m.LayoutDuration || 0) * 1000, styleMs: (m.RecalcStyleDuration || 0) * 1000,
    heapMB: (g.JSHeapUsedSize || 0) / 1048576, nodes: g.Nodes || 0, listeners: g.JSEventListeners || 0, longMs: Math.max(0, ...long), longTasks: long.length };
}
export const busyNow = async h => ((await counters(h)).TaskDuration || 0) * 1000;

// The ERROR lines of the app's own log. (The app catches some failures and only writes them there: a page that "works" can have quietly lost its saved data.)
export async function appLogErrors(page) {
  try {
    return await page.evaluate(async () => {
      const q = typeof LG !== 'undefined' && Array.isArray(LG.q) ? LG.q.slice() : []; let all = '';
      if (typeof lgReadAll === 'function') { try { all = await lgReadAll(); } catch (e) { /* the log is optional */ } }
      return (all + '\n' + q.join('\n')).split('\n').filter(l => /\sERROR \[/.test(l));
    });
  } catch (e) { return []; }
}
