# The library service (usage figures, downloads, ratings, sign-in, reports)

This folder is one small Cloudflare Worker with one D1 database. It began as the opt-in *usage count* (this page) and now also does the download and install counters, optional sign-in by device pairing,
ratings and reviews, and problem reports. **What the rest does, what it keeps and what it cannot know is in [`../docs/service.md`](../docs/service.md).** The steps to put it online, below, cover all of it;
the three secrets it needs (`SESSION_PEPPER`, `MOD_TOKEN`, `GITHUB_TOKEN`) are set after step 4 with `npx wrangler secret put <NAME>`, and without `SESSION_PEPPER` the parts that need it answer "not set up yet".

# Usage figures ("Used 1,245 times")

The website can show how many times each pack has been **really used**, and sort by it ("Most used"). The numbers come from people who chose to turn on
*Pack usage counts* in OpenTick (Settings → Sections & packs). This folder is the small service that collects them. **It is optional**: with no service
the website shows no figures at all and OpenTick sends nothing.

Three different numbers exist and the website labels each one: **downloads** (someone pressed *Download* on the website; counted by the service itself, once per visitor per day, no opt-in), **installs** (an OpenTick on which the person turned counting on added a pack from the library, once per pack per device) and **uses** (the first real use, as described below, also opt-in). Browsing the library and opening a pack page are never counted. The rest of this page is about the opt-in ones, installs and uses.

## What is counted, and what is sent

OpenTick counts a pack **once per device**, after the pack was added *from the library* (never from a file or pasted text, since that may be a changed copy), the first time
the person on that device really uses it: saves or ticks off an entry in one of its sections, runs one of its actions, or picks one of its colour themes. Counting is **off until
the person turns it on**. While it is off OpenTick makes no token, remembers no pack and makes no request.

The whole request for a use, and the one for an install (made when the pack is added; it also carries the pack's version, a number like `1.2.0`, which the service checks against the library):

```
POST <service>/use         { "pack": "study-planner", "token": "9f2c0e1b7a4d4c3e8b6a5d2f1e0c9b8a" }
POST <service>/v1/install  { "pack": "study-planner", "version": "1.2.0", "token": "5a1e…" }
```

- `pack` is the pack's id. `token` is 32 random hex characters made for that one pack on that one device. It is kept only until the service has said it has the count and is then
  **deleted**; it is never reused for another pack and never sent with anything else. It exists so that a retry (the answer was lost) is not counted twice.
- Not sent: anything in an entry, task or note; titles, names, field values; an account, a user or device identifier; the OpenTick version; the time zone or language.
  The service refuses a request with any other field.
- Like any web request it carries the device's IP address. The service does not read, log or store it. (Cloudflare's rate limiter is given it to say "too many requests" and keeps
  nothing of ours; Cloudflare, as the host, sees requests as any host does.)
- The address of the service is published by the library itself, in `index.json` (`"service"`, and the same value as `"usage"` for apps from before 0.10.1), and checked by OpenTick (https only, no login, no query). It is learned only while
  counting is on. Turn counting off and a count still waiting is thrown away.

What the service **keeps for the usage count** (see [`schema.sql`](schema.sql)):

| table | holds |
| --- | --- |
| `counts` | a running total per pack |
| `seen` | a SHA-256 of `"<pack>:<token>"` and the hour it was made, so a repeat is not counted twice. Rows are deleted after `PRUNE_DAYS` (60 by default, never under 7). The totals stay. |

The other tables (accounts, devices, reviews, counters and the short-lived hashes behind the limits) are listed with how long each is kept in [`../docs/service.md`](../docs/service.md#what-it-keeps).

## What the numbers do not mean

Say this wherever the numbers are shown (the website does):

- They only include people who turned counting on, so the real number of people using a pack is **higher**. Packs are not ranked by how good they are, only by how many opted-in devices used them.
- A person with two devices counts twice, once per device, if counting is on in both. Nothing links the two.
- There are no accounts, so a count cannot be verified. Someone who writes their own requests with random tokens can add to a pack's number. The service limits how fast: at most
  10 counts a minute per address (Cloudflare's rate limiter, which is approximate and per Cloudflare location) and **at most `MAX_PER_PACK_HOUR` (200) new counts per pack per hour**, whoever sends them.
  A pack that reaches the hourly cap is told to try again later, and OpenTick does, so a real count is delayed and not thrown away. That slows a flood down; it does not make it impossible. Treat the numbers as a guide.
- The service can lose a count (something fails halfway through writing) but cannot double one: the row that says "counted" is written before the total goes up.

## Putting it online (once)

You need a Cloudflare account (the free plan is enough for this) and Node.js. From this folder:

```sh
npx wrangler login
npx wrangler d1 create opentick-usage                      # prints a database_id
#   → paste it into wrangler.toml, replacing REPLACE-WITH-THE-ID-FROM-wrangler-d1-create
npx wrangler d1 execute opentick-usage --remote --file=schema.sql
npx wrangler secret put SESSION_PEPPER                     # a long random string (16+ characters)
npx wrangler secret put MOD_TOKEN                          # a long random string: your moderator password
npx wrangler secret put GITHUB_TOKEN                       # fine-grained token, this repository only, "Issues: read and write"
npx wrangler deploy                                        # prints https://opentick-usage.<you>.workers.dev
```

Set `SITE_ORIGINS` (the website's address) and, for a fork, `GITHUB_REPO` in `wrangler.toml` first. Upgrading a service that is already online: run `schema.sql` again (every statement is `IF NOT EXISTS`, so what is there stays) and deploy.

Then tell the library where it is, in GitHub: *Settings → Secrets and variables → Actions → Variables → New repository variable* named **`USAGE_URL`**, value the address `wrangler deploy`
printed (no trailing path). Run *Actions → Publish the library → Run workflow*. The new `index.json` carries the address, the website starts showing figures and OpenTick starts sending
(for the people who turned it on).

Check it:

```sh
curl https://opentick-usage.<you>.workers.dev/counts
# {"opentick":"pack-usage","format":1,"updated":"…","counts":{}}
```

The service reads the library's published `index.json` (`INDEX_URL` in `wrangler.toml`) and only counts packs that are in it. If you fork the library, change `INDEX_URL`.

Wrangler 4.36 or later is needed for the rate-limit binding in `wrangler.toml`. If a future Wrangler changes that syntax, the hourly cap and the per-pack validation still hold without it:
remove the `[[ratelimits]]` block and the service runs without the per-address limit.

## Turning it off, or taking the data away

- **Stop showing and collecting:** delete the `USAGE_URL` variable and publish again. The index no longer has an address, so the website shows no figures and OpenTick (the next time it reads
  the index) forgets the address and sends nothing.
- **Delete what it holds:** `npx wrangler d1 execute opentick-usage --remote --command "DELETE FROM seen; DELETE FROM counts;"` for the usage count, or delete the Worker and the database in Cloudflare for everything.

## What was and was not verified

`test/usage.test.mjs` and `test/service.test.mjs` run the Worker's real code against a real SQLite database through an adapter shaped like D1, with real ECDSA keys and signatures (what is accepted and
refused, counting once, the caps, the limiter, an unreachable index, failures halfway, `/counts`, what is stored, pruning, pairing, replayed and tampered requests, reviews and moderation, reports, what is
never stored). The website is tested in a real browser against that same Worker (`test/site.test.mjs`, `test/site-service.test.mjs`), and OpenTick's side in its own tests and, against this Worker, in
`test/app-service.test.mjs`. Each of those tests was also run against deliberately broken copies of the code, to see that they fail.

**Not verified here:** a deployment on Cloudflare itself. The Worker was not run on Cloudflare's runtime or against a real D1 database from the environment where this was written, so the
three commands under "Check it" (and one real count from an OpenTick with counting on) are the first thing to do after deploying. D1 and the rate-limit binding are used only through
`prepare().bind().run()/first()/all()`, `meta.changes` and `limit({ key })`.
