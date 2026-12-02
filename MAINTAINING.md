# Maintaining the library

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

## Usage figures (optional)

The website can show "Used N times" and a "Most used" sort, from people who turned on *Pack usage counts* in OpenTick. It needs the small Cloudflare service in [`usage/`](usage/README.md), which you deploy once yourself (the library does not deploy it).
Until then the website shows **no figures at all, not zeros**, and OpenTick sends nothing. After deploying, set the repository variable **`USAGE_URL`** (*Settings → Secrets and variables → Actions → Variables*) to its address and run *Publish the library*; a value that is set but is not an https address stops the build on purpose. Delete the variable and publish again to switch it off. Read [`usage/README.md`](usage/README.md) for what it keeps and what the numbers do not mean.

## Things to know

- **Codes never change**, because they come from the pack's `id` (`scripts/lib/codes.mjs`; a bundle's code comes from `opentick-bundle:<id>`). Never change that function, and never rename a pack's or bundle's file after it is published (that makes a new one with a new code). `test/run.mjs` has fixed examples that fail if the codes change.
- **The checks need OpenTick's source** (`actions/checkout` of `JebbyCodes/OpenTick`, `main`). If OpenTick changes the pack format in a way that breaks a published pack, the weekly run (and the next pull request) will say so. To hold the library on a known-good OpenTick while that is sorted out, set the repository variable `OPENTICK_REF` (*Settings → Secrets and variables → Actions → Variables*) to a tag, for example `v0.10.0`.
- **Limits** are in `perf-budget.json`; change them there. Shared GitHub machines are noisy, so a ⚠️ means "look" and only ❌ fails; a start-up failure is measured twice before it is reported.
- **Order of releases for 1.2.0:** the library's checks use OpenTick's `main`, and every pack here is made for pack format 3 (`requires.app` is 0.10.0), so merge **OpenTick 0.10.0 first** and this repository after it. Until then the checks print "needs OpenTick 0.10.0" for these packs. (An OpenTick older than 0.10.0 that is given a format 3 pack refuses it with “This pack was made for a newer OpenTick. Please update the app, then try again.” and adds nothing.)
- **A new OpenTick release** changes nothing here unless the pack or index format changed. The index has `"format": 1`; OpenTick refuses a newer index politely ("please update OpenTick").
- **Run it on demand:** *Actions → Performance check → Run workflow* (leave the box empty for every pack, or list pack ids).
- **Keeping the workflows current:** every workflow runs on Node.js 24 (the same as OpenTick's own CI) and on action versions that themselves run on Node 24. Dependabot (`.github/dependabot.yml`) opens a pull request when an action has a newer version. When a new Node.js LTS line becomes the one OpenTick uses, change `node-version` in the three workflows that set it and `engines` in `package.json` together.
- **Reviewing a pack that asks for permissions:** the checks only show that OpenTick reads the file as written; they do not judge access. Before merging, read the `permissions` block against the pack's actions, panels and reminders: every permission is used, optional, as narrow as it can be (fields and `pack-created` records), and explained in plain words. Be wary of `view_record_details`, `list_records`, `update_specific_fields`, the delete permissions and `reminders.*_user_reminders`.
- **The website's pages** are written in Markdown and built into HTML by `scripts/build-site.mjs`: `docs/*.md` become `docs/<name>.html` (the order is `DOC_ORDER` in that file), `legal/*.md` become the privacy, terms, accessibility, licences and report pages, and `CONTRIBUTING.md`, `SECURITY.md` and `CHANGELOG.md` become pages of their own. The version shown on the site comes from `package.json`. Nothing is loaded from another site: the Content-Security-Policy in every page allows only the site itself (and `https:` for reading `index.json` and the pack files).
- **The legal pages are a starting point, not legal advice.** `legal/privacy.md` and `legal/terms.md` describe what the library really does (it keeps nothing about visitors, the optional usage service keeps a pack id and a random code). If you deploy the usage service, change the website's host, add analytics, or accept packs under another licence, change those pages first, and have someone qualified in your country read them. Check that the ways to reach you in `legal/report.md` and `SECURITY.md` are still right.
- **Icons on the site** use shapes from Feather (MIT) and Lucide (ISC); their notices are in `legal/licences.md` and must stay.
- **Icon packs** are compiled from `sources/` by `npm run icons`. Never edit a compiled `packs/<id>.json` for an icon pack by hand; `npm run check` fails if it is not what the folder makes.
