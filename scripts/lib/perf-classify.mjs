// Who is at fault? The performance check can fail for four different reasons, and only one of them is the pack's:
//
//   pack          the pack is the cause: OpenTick refuses its file, it draws nothing, it throws only when installed, it is far too heavy
//   app           OpenTick is the cause: it cannot read back the data it saved itself, or it already misbehaves without any pack
//   infra         the machine or the browser is the cause: the browser crashed, a page did not load in time, the process was killed
//   harness       this script is the cause: it threw something it did not expect
//   unknown       the saved data did not come back exactly and nothing says why: what the script made, the way the app reads it back, or the pack
//
// "pack" is a failure of the pack. The other three are INCONCLUSIVE: the check could not tell, and says so, instead of blaming a pack for something it did
// not do. When in doubt the answer is "inconclusive", never "pack".

export const KINDS = {
  pack: { label: 'the pack', fails: true },
  app: { label: 'OpenTick', fails: false },
  infra: { label: 'the test machine or browser', fails: false },
  harness: { label: 'the performance check itself', fails: false },
  unknown: { label: 'not known', fails: false },
};

// An error the script raises on purpose, with the cause already known.
export class CheckError extends Error {
  constructor(kind, code, message, detail) { super(message); this.name = 'CheckError'; this.kind = kind; this.code = code; this.detail = detail || ''; }
}

const INFRA = [
  /Target (page, context or browser )?(has been )?closed/i, /Browser has been closed/i, /browser(Context)?\.(newContext|newPage|close)/i, /Protocol error/i, /Session closed/i,
  /Timeout \d+ms exceeded/i, /Navigation (failed|timeout)/i, /net::ERR_/i, /ECONNRESET|EPIPE|ENOSPC|ENOMEM|EMFILE/i, /Execution context was destroyed/i,
  /crash(ed)?/i, /out of memory/i, /Failed to launch|Executable doesn't exist|browserType\.launch/i, /waiting for (locator|selector)/i,
];

// -> { kind, code, message }: what an exception thrown while checking one pack means
export function classifyError(e) {
  if (e instanceof CheckError) return { kind: e.kind, code: e.code, message: e.message, detail: e.detail };
  const msg = String((e && e.message) || e || 'unknown error').split('\n')[0].slice(0, 300);
  if (INFRA.some(rx => rx.test(msg))) return { kind: 'infra', code: 'browser', message: `The browser or the test machine failed: ${msg}`, detail: '' };
  return { kind: 'harness', code: 'unexpected', message: `The performance check hit something it did not expect (this is not a verdict on the pack): ${msg}`, detail: '' };
}

// The lines the app wrote to its own log at ERROR level about reading or saving its data ("[storage] …"); that is how a failure the app swallowed becomes visible.
export function storageErrors(lines) {
  return [...new Set((lines || []).filter(l => /\bERROR \[storage\]/.test(l)).map(l => l.replace(/^\S+\s+ERROR \[storage\]\s*/, '').slice(0, 300)))];
}
// "ReferenceError: Cannot access 'x' before initialization": the one thing in the app's own words that explains a boot-time failure; pulled out of a log line
export function errorFromLog(line) {
  const m = /"name":"([^"]+)","message":"((?:[^"\\]|\\.)*)"/.exec(line || '');
  return m ? `${m[1]}: ${m[2].replace(/\\"/g, '"')}` : '';
}
