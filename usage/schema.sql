-- OpenTick pack usage counts: everything the usage service keeps. There is nothing else: no IP address, no user, device or account, no entry or note.
--
--   counts  one running total per pack (what the website shows)
--   seen    one row per counted installation, only so that a repeated request is not counted twice. `h` is a SHA-256 of "<pack>:<random token>": the token is made
--           by OpenTick for ONE pack on ONE device, is deleted there once the count is received, and means nothing anywhere else. `hr` is the hour (hours since 1970) the
--           row was made, used for the per-pack hourly cap and for deleting old rows (see PRUNE_DAYS in wrangler.toml); the total in `counts` stays.
CREATE TABLE IF NOT EXISTS counts (
  pack TEXT PRIMARY KEY,
  n    INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS seen (
  pack TEXT NOT NULL,
  h    TEXT NOT NULL,
  hr   INTEGER NOT NULL,
  PRIMARY KEY (pack, h)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS seen_pack_hr ON seen (pack, hr);
CREATE INDEX IF NOT EXISTS seen_hr ON seen (hr);

-- ===== The library service, version 1 (OpenTick 0.10.1 / OpenTick-Packs 1.3.0): everything `/v1/*` keeps. Still no IP address, no user agent, no page view. =====
--
--   stats       downloads and installs per pack or bundle (aggregate totals; `counts` above stays "uses")
--   dl_seen     one row per (pack, salted hash of the address and the day) so a download is counted once a day per visitor; the salt changes daily and the rows are deleted
--               after two days. The address itself is never stored.
--   inst_seen   like `seen`, for "installed from the library" (a hash of "<pack>:<random token made on the device for this pack>")
--   rl          the rate limiter's buckets: a salted hash (not the address), a time bucket and a count. Deleted after two days.
--   accounts, devices, sessions, pairings, nonces   optional sign-in by device pairing: an account is a random id; a device is a public key (the private key never leaves
--               the device); a session is the SHA-256 of a random token the browser holds; a pairing is a 10-minute code. No e-mail, no password, no sync login.
--   installed   the packs a person chose to share with their account (library ids and versions only)
--   reviews, reports   ratings with an optional comment; reports of a review by readers
--   private_reports, issue_queue, issue_seen   issue reports: security ones are kept here and never published; others wait here only if GitHub was unreachable
CREATE TABLE IF NOT EXISTS stats (
  kind      TEXT NOT NULL,
  id        TEXT NOT NULL,
  downloads INTEGER NOT NULL DEFAULT 0,
  installs  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (kind, id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS dl_seen (
  kind TEXT NOT NULL, id TEXT NOT NULL, h TEXT NOT NULL, day INTEGER NOT NULL,
  PRIMARY KEY (kind, id, h)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS dl_seen_day ON dl_seen (day);
CREATE TABLE IF NOT EXISTS inst_seen (
  pack TEXT NOT NULL, h TEXT NOT NULL, hr INTEGER NOT NULL,
  PRIMARY KEY (pack, h)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS inst_seen_hr ON inst_seen (hr);
CREATE TABLE IF NOT EXISTS rl (
  k TEXT NOT NULL, b INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (k, b)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS rl_at ON rl (at);

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY, account TEXT NOT NULL, jwk TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, last INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS devices_account ON devices (account);
CREATE TABLE IF NOT EXISTS sessions (
  h TEXT PRIMARY KEY, account TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account);
CREATE TABLE IF NOT EXISTS pairings (
  code TEXT PRIMARY KEY, poll_h TEXT NOT NULL, account TEXT, name TEXT NOT NULL DEFAULT '', expires INTEGER NOT NULL, fails INTEGER NOT NULL DEFAULT 0, done TEXT
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS nonces (
  h TEXT PRIMARY KEY, at INTEGER NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS nonces_at ON nonces (at);

CREATE TABLE IF NOT EXISTS installed (
  account TEXT NOT NULL, device TEXT NOT NULL, kind TEXT NOT NULL, id TEXT NOT NULL, version TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (account, device, kind, id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS reviews (
  rid INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL, pid TEXT NOT NULL, account TEXT NOT NULL,
  stars INTEGER NOT NULL, comment TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'ok', created INTEGER NOT NULL, edited INTEGER NOT NULL,
  UNIQUE (kind, pid, account)
);
CREATE INDEX IF NOT EXISTS reviews_target ON reviews (kind, pid, status, rid);
CREATE INDEX IF NOT EXISTS reviews_account ON reviews (account);
CREATE TABLE IF NOT EXISTS reports (
  rid INTEGER NOT NULL, h TEXT NOT NULL, reason TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL,
  PRIMARY KEY (rid, h)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS private_reports (
  n INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, pid TEXT NOT NULL, version TEXT NOT NULL, category TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', diag TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS issue_queue (
  n INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT NOT NULL, tries INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS issue_seen (
  h TEXT PRIMARY KEY, at INTEGER NOT NULL
) WITHOUT ROWID;
