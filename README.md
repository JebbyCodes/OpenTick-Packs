<div align="center">
  <img src="site/logo.png" alt="OpenTick" width="128">

  # OpenTick Packs

  <a href="https://unlicense.org"><img src="https://img.shields.io/badge/license-Unlicense-blue.svg" alt="Unlicense"></a>
  <a href="https://github.com/JebbyCodes/OpenTick-Packs/actions/workflows/validate.yml"><img src="https://img.shields.io/github/actions/workflow/status/JebbyCodes/OpenTick-Packs/validate.yml?label=check%20packs" alt="Check packs"></a>
  <a href="https://github.com/JebbyCodes/OpenTick-Packs/actions/workflows/performance.yml"><img src="https://img.shields.io/github/actions/workflow/status/JebbyCodes/OpenTick-Packs/performance.yml?label=performance" alt="Performance check"></a>
  <a href="https://github.com/JebbyCodes/OpenTick"><img src="https://img.shields.io/badge/for-OpenTick-e09f00" alt="For OpenTick"></a>
</div>

The pack library for [OpenTick](https://github.com/JebbyCodes/OpenTick): ready-made **sections**, **themes**, **icon sets**, extra **task and note fields**, quick **buttons**, **panels** (the real Focus timer on a page, live lists) and **drawing kits**, made by people like you, and **bundles** that install several of them with one code. Every pack and bundle has **screenshots** of itself in a real OpenTick, in the look of *your* OpenTick.

**Browse them:** https://jebbycodes.github.io/OpenTick-Packs/ · **Make your own:** [the pack documentation](docs/README.md)

> **Early stage: updates may introduce breaking changes.** OpenTick Packs is still evolving quickly. Until a 2.0 release, a new version can change the pack format, the permission names, the code format, the library index or what a section, theme or bundle looks like, without a long deprecation period. A pack that works today may need updating, or stop working, after an update: read the [changelog](CHANGELOG.md) before updating, and pin the versions you depend on.

## What's new in 1.5.0

- **Format 6** (OpenTick 0.11.0): see [Format 6](docs/format-6.md). A pack can now draw **its own things in the app** (the real **Focus timer**, a live list of any section, a number, a drawing, or a sandboxed panel with its own code: [Panels](docs/panels.md)), bring **tools for drawing** ([Drawing](docs/drawing.md)), reach **every section** (Focus, Calendar, Statistics, History, Boards, Days off, Drawings, Attached files, Tags and Settings), **keep one section in step with another** (every class becomes a subject), and a theme can change **fonts, sounds, layout, the look of Glass, keyword colours and drawing colours** ([Themes](docs/themes.md#more-than-colours-format-6)).
- **Screenshots** of every pack and bundle, taken in a real OpenTick, in Dark, Light, Glass and each theme the pack brings, shown on the website and inside OpenTick in **the look of your own OpenTick** ([Screenshots](docs/screenshots.md)).
- **Tag-driven releases**: pushing a tag such as `v1.5.0` bumps the version and writes the changelog and timeline for you ([Maintaining](MAINTAINING.md)).

> **Breaking changes can happen at this stage.** A theme with a fonts or glass part, a panel or a drawing kit is format 6 and needs OpenTick 0.11.0: an older OpenTick adds the pack with a warning and leaves those parts out. Read the [changelog](CHANGELOG.md).

## Using a pack

Every pack has a **code**, like `HN6G-1CE5`. In OpenTick open *Settings → Sections & packs → Pack library*, type the code, look at what is in the pack, and add it. On the website, **Open with app** (next to *Copy code*) opens OpenTick with the code already filled in; you still look the pack over before anything is added. You can also **browse the whole library** from the same place, or download a pack's file from the website and use *Add a pack…* instead. A **bundle** has a code too: it shows the packs it holds, and you choose which to install.

**Updating.** A new version of a pack replaces the old one in place: what you typed is kept and nothing is duplicated. A pack made for a newer OpenTick than yours shows a warning, and you can still go on. Checking for updates is **off by default** (*Settings → Sections & packs*), and a check sends nothing about you.

OpenTick only contacts the library when you press one of those buttons (or turn the daily check on), and sends nothing about you or your data. A pack is data (sections, entries, colours, icons, buttons, field definitions, drawing kits). The one kind of code a pack can carry is a **panel with code** (format 6): it stays off until you turn it on, for that exact code and on that device only, and runs in a sandbox with no internet that can do only what the pack was allowed to do. A pack can also *ask* to work with your Tasks, Notes or reminders (for example to add a reading task for a book, to add buttons, or to add fields to every task); you see exactly what it asks for in plain words before you add it, **nothing is allowed unless you tick it**, a pack works without any of it, and you can take a permission back at any time.

## Sharing a pack

Send a pull request with one file, `packs/<id>.json` (or `bundles/<id>.json`). See **[CONTRIBUTING.md](CONTRIBUTING.md)**: the GitHub website is enough, no Git needed. How to make every kind of pack is in **[docs/](docs/README.md)**. Every pull request gets two automatic checks, and a human review:

1. **Check packs.** OpenTick's own code reads the file and nothing may need changing, plus the library's rules (licence, version, size, readable themes, no personal data).
2. **Performance check.** The pack is installed into a real OpenTick in a headless browser (a desktop and a phone-sized screen, on a slowed-down processor), filled with realistic data, and start-up time, memory, drawing time and errors are compared with the same app without it. When the check cannot tell whether the pack or something else is at fault, it says so (❔ inconclusive) instead of failing the pack.

When it is merged the library is rebuilt and the pack's code works everywhere within a few minutes.

## How it fits together

```
packs/<id>.json          one pack per file: this is what people contribute
bundles/<id>.json        a bundle: a short list of packs installed with one code
sources/<id>/            the SVG drawings of an icon pack; scripts/icons-compile.mjs turns them into packs/<id>.json
docs/                    how to make every kind of pack and bundle (also built into the website)
legal/                   privacy, terms, accessibility, licences and how to report a problem (also built into the website)
scripts/validate.mjs     check 1 (reads packs with OpenTick's own packParse; the rules are in scripts/lib/rules.mjs)
scripts/perf.mjs         check 2 (Playwright + Chromium; the limits are in perf-budget.json)
scripts/screenshots.mjs  the screenshots of every pack and bundle, in a real OpenTick (made when the site is published, not kept in the repository)
scripts/build-site.mjs   builds _site/: the website + docs + legal pages + index.json (every pack, bundle and code) + packs/ + bundles/
site/                    the website's own code (plain HTML, CSS and JS; the pages themselves are built from Markdown)
usage/                   the optional library service (a Cloudflare Worker + D1: download and install counts, ratings, sign-in by pairing a device, problem reports; you deploy it once, see usage/README.md and docs/service.md)
.github/workflows/       validate.yml, performance.yml, pr-comment.yml, publish.yml
```

- A pack's **code** is worked out from its `id` (`scripts/lib/codes.mjs`), and a bundle's from its own id, so a code never changes and nothing has to hand codes out.
- `index.json` is **generated** when a pull request is merged (`publish.yml`) and served by GitHub Pages together with the website and the pack files. It is not in the repository. OpenTick reads `index.json` and `packs/<id>.json` from there and checks every file against the size and SHA-256 the index lists.
- **Figures, ratings, sign-in and reports** are optional and come from one small service ([`usage/`](usage/README.md), described in [`docs/service.md`](docs/service.md)). *Downloads* are people who pressed *Download* on the website; *installs* and *uses* come only from people who turned on *Pack usage counts* in OpenTick (off by default; once per pack per device; only the pack's id, for an install its version, and a random code are sent). **Stars and reviews** need an account that is made by *linking a device* (no password, no e-mail, no sync account: a key made on the device). **Report a problem** creates an issue in this repository (a security report stays private). The website shows no figures, never a zero, and no sign-in or report button until the service is deployed and its address is set as the `USAGE_URL` repository variable.
- The checks use OpenTick's source (a checkout of the OpenTick repository, `main` by default) and its test harness, so the library accepts exactly what the app accepts. Set the repository variable `OPENTICK_REF` to pin a different branch or tag.

## Running it locally

You need [Node.js](https://nodejs.org) 24 or newer, the version the workflows use.

```sh
git clone https://github.com/JebbyCodes/OpenTick.git ../OpenTick
npm install && npx playwright install chromium
npm test         # the library's own tests (needs OpenTick next to this folder)
npm run check    # the rules, for every pack and bundle
npm run perf     # the performance and error check, for every pack
npm run shots    # the screenshots of every pack and bundle, into ./shots (needs the browser)
npm run icons    # compile the SVG files in sources/ into icon packs (npm run icons:check only looks)
npm run build    # build the website and index.json into _site/
npm run serve    # build and open the website at http://localhost:8080
```

## For the maintainer

One-time setup is in [MAINTAINING.md](MAINTAINING.md).

## Licence

The tooling, the website's own code and the logo are public domain under the [Unlicense](https://unlicense.org) (see [LICENSE](LICENSE)), the same as [OpenTick](https://github.com/JebbyCodes/OpenTick). A few small icons on the website use Feather (MIT) and Lucide (ISC) shapes; their notices are on the [Licences](legal/licences.md) page. The packs made by OpenTick are Unlicense too; every other pack keeps the licence in its own `license` field.
