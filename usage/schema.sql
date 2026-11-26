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
