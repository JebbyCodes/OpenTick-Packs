# Maintaining the library

> **Early stage: updates may introduce breaking changes.** OpenTick Packs is still evolving quickly. Until a 2.0 release, a new version can change the pack format, the permission names, the code format, the library index or what a section, theme or bundle looks like, without a long deprecation period. A pack that works today may need updating, or stop working, after an update: read the [changelog](CHANGELOG.md) before updating, and pin the versions you depend on.

## One-time setup on GitHub

1. **Pages:** *Settings → Pages → Build and deployment → Source:* **GitHub Actions**. (The site and `index.json` are published by `publish.yml`; OpenTick reads them from `https://jebbycodes.github.io/OpenTick-Packs/`.)
2. **Workflow permissions:** *Settings → Actions → General → Workflow permissions* can stay on "Read repository contents". The comment workflow asks for the one extra permission it needs in its own file. Under *Fork pull request workflows*, keep "Require approval for first-time contributors" **on**: the checks run a headless browser, so a person looks at a first pull request before it runs.
3. **Branch protection for `main`** (*Settings → Branches → Add rule*): require a pull request, require approval, **require review from Code Owners**, and require the status checks **Check packs** and **Performance check**.
4. **Labels** (optional): `pack-problem` (used by the issue form).

## When a pack is submitted

1. Approve the workflow run if GitHub asks (first-time contributor).
2. Read the two comments the bot leaves: the **code** the pack will get, the problems, the speed table.
3. Read the pack itself ("Files changed"): is it useful, original or properly licensed, free of personal data, free of ads and spam, appropriate? For an **icon pack** the SVG files in `sources/<id>/` are what to look at; the check has already confirmed that `packs/<id>.json` is exactly what they compile to. For a **bundle**, read the list: each pack it names exists, and the `note` on each says honestly what that part is for.
4. Merge. `publish.yml` checks everything once more and publishes; the code works in OpenTick within a few minutes.

To take a pack down: delete its file in a pull request (or straight on `main`). Its code stops working at the next publish. A bundle that lists the pack has to be changed in the same pull request, and the check says so.

Pull requests from people who do not maintain the library may change only `packs/`, `bundles/` and the SVG files and `pack.json` of an icon pack in `sources/<id>/` (the check runs with `--strict-scope` for them). Anything else (scripts, site, docs, workflows) is yours to change.

## Releasing the library

**Push a tag. That is the whole release.**

```sh
git tag v1.5.0
git push origin v1.5.0
```

You do **not** edit `package.json`, `CHANGELOG.md` or `docs/TIMELINE.md` first. The **Release** workflow (`.github/workflows/release.yml`) does it from the tag, with nobody typing anything:

1. sets the library's version in `package.json` (the one number that names a release: `index.json` reads it when the site is built);
2. writes the **CHANGELOG** section from the commits (or merged pull-request titles) since the previous tag, sorted into Added, Changed, Fixed, Security, Performance and Dependencies. A `## Unreleased` section that somebody wrote by hand is kept exactly as it is and becomes the version's section; run `node scripts/release/changelog.mjs --version 1.5.0` to see what it would write;
3. regenerates **`docs/TIMELINE.md`** (the library's timeline, newest first, made from the CHANGELOG; a release's date comes from its tag);
4. commits that as `chore(release): v1.5.0` to the default branch (or to a branch `release/v1.5.0` and a pull request when the branch is protected or has moved on), **moves the tag onto that commit**, runs the library's whole test suite, makes the **GitHub Release** with the changelog section as its notes, and starts the **Publish** workflow so the website and `index.json` carry the new version.

It refuses a tag that is older than the version in `package.json` (a release cannot go backwards) and anything that is not `vX.Y.Z` or `vX.Y.Z-pre` (a tag with a dash makes a pre-release). It needs no setting beyond *Settings → Actions → General → Workflow permissions → Read and write permissions*. If tags are protected from being moved, the run says which command to run instead.

**Try it without releasing:** *Actions → Release → Run workflow*, leave *publish* off. It brings everything to the version in `package.json` inside the runner, runs the tests, and pushes and releases nothing.

**By hand,** to look at what will be written before tagging: `node scripts/release/sync-version.mjs --tag v1.5.0`, then `git diff`, and `git checkout .` to undo. `node scripts/release/sync-version.mjs --tag v1.5.0 --check` and `node scripts/release/timeline.mjs --check` fail when the files disagree with the tag (`npm test` runs the second).

The library's version is **not** OpenTick's version, a pack's `version` or a pack `format`: none of them changes because of a tag here.

**Releases that are written by people.** If you would rather word the notes yourself, write them under `## Unreleased` (or under `## 1.5.0`) in a pull request before tagging; the workflow keeps them as they are.

## Screenshots

The pictures of every pack and bundle ([docs/screenshots.md](docs/screenshots.md)) are made by the **Publish** workflow every time the site is built: it builds OpenTick, runs `node scripts/screenshots.mjs --out shots` (about a minute for all packs, with the browser cached between runs) and passes the folder to `build-site.mjs` through `OPENTICK_SHOTS`. They are **not kept in the repository** (`shots/` is ignored). A pack that cannot be photographed is listed in the log and in `shots/manifest.json` under `skipped`, with the reason; it never stops a publish. To see them on your machine: `OPENTICK_DIR=../OpenTick npm run shots`, then `node scripts/build-site.mjs --shots shots` and `npm run serve`.

## The library service (optional): figures, ratings, sign-in, reports

The website can show downloads, installs and uses, sort by them, show star ratings and reviews, let people sign in by linking an OpenTick device, show which packs they already have and take problem reports. All of it comes from the small Cloudflare service in [`usage/`](usage/README.md), which you deploy once yourself (the library does not deploy it); [`docs/service.md`](docs/service.md) says what it does and keeps.
Until then the website shows **no figures at all, not zeros**, no stars, no sign-in and no report button, and OpenTick sends nothing. It needs three secrets set with `wrangler secret put`, **never written in this repository**: `SESSION_PEPPER`, `MOD_TOKEN` and `GITHUB_TOKEN` (a fine-grained token for this repository only with *Issues: read and write*). After deploying, set the repository variable **`USAGE_URL`** (*Settings → Secrets and variables → Actions → Variables*) to its address and run *Publish the library*; a value that is set but is not an https address stops the build on purpose. Delete the variable and publish again to switch it off. Read [`usage/README.md`](usage/README.md) for what it keeps and what the numbers do not mean.

**Moderating.** Reviews with a link or repeated text are held automatically, and three different readers reporting one review hold it. You list what is waiting, and set a review to `ok`, `held` or `removed`, with the moderator token (commands in [`docs/service.md`](docs/service.md#running-it)). *Security* reports are never made into public issues: read them with `GET /v1/admin/reports?private=1` and answer through GitHub's private vulnerability reporting. Reports about packs arrive as issues labelled `pack-report`, `cat:<category>` and `pack:<id>`; if GitHub cannot be reached the service keeps the report and sends it later.

## Things to know

- **Codes never change**, because they come from the pack's `id` (`scripts/lib/codes.mjs`; a bundle's code comes from `opentick-bundle:<id>`). Never change that function, and never rename a pack's or bundle's file after it is published (that makes a new one with a new code). `test/run.mjs` has fixed examples that fail if the codes change.
- **The checks need OpenTick's source** (`actions/checkout` of `JebbyCodes/OpenTick`, `main`). If OpenTick changes the pack format in a way that breaks a published pack, the weekly run (and the next pull request) will say so. To hold the library on a known-good OpenTick while that is sorted out, set the repository variable `OPENTICK_REF` (*Settings → Secrets and variables → Actions → Variables*) to a tag, for example `v0.10.0`.
- **Limits** are in `perf-budget.json`; change them there. Shared GitHub machines are noisy, so a ⚠️ means "look" and only ❌ fails; and a limit only fails a pack when the median is over it **and** at least three runs in four are (a start-up result that is over its limit is measured again with more pairs first). Anything else that is over is **❔ inconclusive**.
- **What ❔ inconclusive means:** the check could not tell, and says who is at fault: *OpenTick* (it cannot read back the data it saved, or it shows an error even with no pack installed), *the test machine, the browser or the measurement* (a crash, a timeout, numbers too unsteady), or *the performance check itself* (it threw something it did not expect). It is never a pass and never a failure of the pack. `node scripts/perf.mjs` exits 0 when everything was conclusive and nothing failed, 1 when a pack failed, 2 when the script itself broke, and **3 when nothing failed but something is inconclusive** (add `--allow-inconclusive` to exit 0 there). The Performance check workflow runs it without that flag, so an inconclusive run is visibly not green: look at the report, and if it says OpenTick is at fault, fix or revert OpenTick (or pin `OPENTICK_REF`) rather than touching a pack.
- **What the numbers are** (the same words are in every report and in `report/perf.json`): *CPU* is main-thread busy time of the page (the browser's own `TaskDuration` counter) with the processor slowed down, so it is "ms on a slower processor", not this machine's CPU time; *start-up cost* is CPU with the pack minus CPU without it, in pairs taking turns to go first; *memory* is the JavaScript heap after two forced garbage collections, with minus without; *render* is the time from calling the app's `render()` until the browser has had two animation frames to show it. The data used (a seed, so it repeats exactly) is made in `scripts/lib/perf-data.mjs` from what the pack itself defines; nothing in it knows a pack by name.
- **How long it takes:** about a minute per pack or bundle at the default 5 runs, measured on both screen sizes (all 15 packs and both bundles took about 17 minutes in one local run). The whole check stops spending time when it has used 21 minutes (`--minutes`; `0` means no limit), measuring the packs still to do with fewer runs (never fewer than 2) and saying so, so the job's 30-minute limit is never what ends it.
- **Order of releases for 1.2.0:** the library's checks use OpenTick's `main`, and every pack here is made for pack format 3 (`requires.app` is 0.10.0), so merge **OpenTick 0.10.0 first** and this repository after it. Until then the checks print "needs OpenTick 0.10.0" for these packs. (An OpenTick older than 0.10.0 that is given a format 3 pack refuses it with “This pack was made for a newer OpenTick. Please update the app, then try again.” and adds nothing.)
- **Order of releases for 1.4.0:** the checks use OpenTick's `main`, and the A-level revision planner (1.1.0) is now format 5, so merge and tag **OpenTick 0.10.2 first**, then this repository. Until then the checks run against an OpenTick that does not know format 5 and will say so. Tag **Packs v1.4.0** after the library's own pull request is merged, as for earlier releases.
- **Order of releases for 1.5.0:** the checks use OpenTick's `main`, and the A-level revision planner (1.3.0) and the three new examples are format 6, so merge and tag **OpenTick 0.11.0 first**, then this repository. Until then the checks run against an OpenTick that does not know format 6 and say so.
- **A new OpenTick release** changes nothing here unless the pack or index format changed. The index has `"format": 1`; OpenTick refuses a newer index politely ("please update OpenTick").
- **Run it on demand:** *Actions → Performance check → Run workflow* (leave the box empty for every pack, or list pack ids).
- **Keeping the workflows current:** every workflow runs on Node.js 24 (the same as OpenTick's own CI) and on action versions that themselves run on Node 24. Dependabot (`.github/dependabot.yml`) opens a pull request when an action has a newer version. When a new Node.js LTS line becomes the one OpenTick uses, change `node-version` in the three workflows that set it and `engines` in `package.json` together.
- **Reviewing a pack that asks for permissions:** the checks only show that OpenTick reads the file as written; they do not judge access. Before merging, read the `permissions` block against the pack's actions, panels and reminders: every permission is used, optional, as narrow as it can be (fields and `pack-created` records), and explained in plain words. Be wary of `view_record_details`, `list_records`, `update_specific_fields`, the delete permissions and `reminders.*_user_reminders`.
- **The website's pages** are written in Markdown and built into HTML by `scripts/build-site.mjs`: `docs/*.md` become `docs/<name>.html` (the order is `DOC_ORDER` in that file), `legal/*.md` become the privacy, terms, accessibility, licences and report pages, and `CONTRIBUTING.md`, `SECURITY.md` and `CHANGELOG.md` become pages of their own. The version shown on the site comes from `package.json`. Nothing is loaded from another site: the Content-Security-Policy in every page allows only the site itself (and `https:` for reading `index.json` and the pack files).
- **The legal pages are a starting point, not legal advice.** `legal/privacy.md` and `legal/terms.md` describe what the library really does (it keeps nothing about visitors; the optional service keeps counts, hashes that expire, and, for people who sign in, an account, its linked devices' public keys, reviews and installed lists: see `docs/service.md`). If you deploy the usage service, change the website's host, add analytics, or accept packs under another licence, change those pages first, and have someone qualified in your country read them. Check that the ways to reach you in `legal/report.md` and `SECURITY.md` are still right.
- **Icons on the site** use shapes from Feather (MIT) and Lucide (ISC); their notices are in `legal/licences.md` and must stay.
- **Icon packs** are compiled from `sources/` by `npm run icons`. Never edit a compiled `packs/<id>.json` for an icon pack by hand; `npm run check` fails if it is not what the folder makes.
