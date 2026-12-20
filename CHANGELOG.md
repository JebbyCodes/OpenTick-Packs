# Changelog

The pack library's own version (`package.json`). It is separate from OpenTick's version and from the pack **format** (`"format"` in a pack and in `index.json`): neither of those changes just because this number does.

## 1.5.0

For OpenTick 0.11.0. **Pack format 6 is added.** Every pack and bundle published as 1.4.0 keeps its format, its code and its version (one exception, the A-level revision planner, below), and the index format is unchanged. The library's documentation has a new page for each new part.

> **Breaking changes at this stage.** The library is in its early stage and updates may introduce breaking changes. In this release: the pack **format number goes to 6** (a pack that uses a panel, a drawing kit, a theme with a font, sounds, layout or Glass numbers, a keep-in-step rule, or one of the ten new sections must say `"format": 6`, and the checks refuse one that says less); the index rows of packs and bundles carry new keys (`panels`, `codePanels`, `draw`, `looks`, `shots`: older apps ignore them); and the docs' statement that "a pack never runs code" is replaced by "except a panel with code that the person turned on".

**Added**

- **Pack format 6** ([docs/format-6.md](docs/format-6.md)): panels, a drawing kit, more in a theme, ten more sections and keep-in-step rules, all checked against a real OpenTick 0.11.0.
- **Panels** ([docs/panels.md](docs/panels.md)): pieces drawn inside the app, on a page of the pack's own or on one of OpenTick's (the Focus tab, Tasks, Calendar, Statistics and the rest). An **embed** is drawn by OpenTick and needs no code: the **real Focus timer** (with Start, Pause, Skip and Reset buttons if the pack may use them), a live list of any section, one number, a drawing or a stencil, some text. A **panel with code** carries its own `html`, `css` and `js` for anything else: it is **off until the person turns it on**, for exactly that code and on that device only, runs in an iframe with `sandbox="allow-scripts"` and a Content-Security-Policy that allows no network, inside a Worker with `fetch`, sockets and storage removed, draws only what an allow-list lets through, writes only right after a real press, asks before deleting, and reaches the app only through the pack's own permissions (20 calls a second, 240 a minute).
- **Drawing** ([docs/drawing.md](docs/drawing.md)): a pack can bring **colour palettes, papers and stencils** for the drawing editor in notes (plain data, no permission), read and write the person's **drawings** (the `drawings` section; the picture and the strokes need `view_record_details`), show a drawing or a stencil on a page, and choose the colours and paper new drawings start with. Drawings leave OpenTick as ordinary Markdown with an SVG picture, and come back editable.
- **Themes change more than colours** ([docs/themes.md](docs/themes.md#more-than-colours-format-6)): typefaces (including up to two embedded font files), **sounds** written as notes, **layout** (row spacing, corner radius, which side the sidebar is on, panel widths), the numbers and colours of the **Glass** look, the colours of the **keywords** typed into a task (date, time, priority, tag, …), and the colours a **new drawing** starts with. A theme's `base` can now be any built-in theme, including `glass` and `glass-dark`. The person can switch each part off, and what they chose themself always wins.
- **Ten more sections a pack can reach** ([docs/sections.md](docs/sections.md#the-sections-a-pack-can-reach-format-6), [docs/permissions.md](docs/permissions.md)): the **Focus timer itself**, Calendar, Statistics, History, Boards, Days off and cancelled lessons, Drawings, Attached files (never their contents), Tags and a short, safe list of Settings (never keys, passwords, sync, encryption or accounts). Permission by permission, as before.
- **Keep one section in step with another** ([docs/sections.md](docs/sections.md#keeping-a-section-in-step-format-6)): `sync` rules fill a section from another (every class becomes a subject, and renaming the class renames the subject) and fill an entry from the record its own reference field points at. They read through the pack's own permissions, never delete anything, and do not make an entry the person deleted again.
- **Screenshots of every pack and bundle** ([docs/screenshots.md](docs/screenshots.md)): taken by `scripts/screenshots.mjs` in a real OpenTick in Dark, Light and Glass and in each theme the pack brings, shown on the website cards and pages and inside OpenTick, **in the look of the visitor's own OpenTick**. OpenTick's *Open the website* link tells the page its look in the part of the address after the `#` (never sent to any server; the look and the theme's name, nothing else); the person can turn the pictures off in OpenTick, and then none is asked for. The publish workflow takes them when the site is built; a pack that cannot be photographed costs only its pictures.
- **Tag-driven releases.** Push a tag such as `v1.5.0` and the new `Release` workflow does everything: sets the version, writes the CHANGELOG section from the commits since the previous tag (a hand-written `## Unreleased` section is kept and becomes the version's), regenerates [docs/TIMELINE.md](docs/TIMELINE.md), commits that, moves the tag onto the commit, runs the tests, makes the GitHub Release and starts the publish. Nothing is edited by hand first, and the tag, the code and the notes always agree. See [MAINTAINING.md](MAINTAINING.md).
- **A timeline** ([docs/TIMELINE.md](docs/TIMELINE.md)), made from this file and kept up to date by the release workflow; `npm test` checks that it is.
- **Three tested examples**: [example-panels.json](docs/examples/example-panels.json) (the Focus timer, a list and a code panel), [example-drawing.json](docs/examples/example-drawing.json) (a palette, a paper, a stencil and a panel that shows it) and [example-theme.json](docs/examples/example-theme.json) (a Glass theme with a font, a sound, a layout and keyword and drawing colours).
- **Documentation**: new pages [Format 6](docs/format-6.md), [Panels](docs/panels.md), [Drawing](docs/drawing.md) and [Screenshots](docs/screenshots.md), and updates to Themes, Sections, Permissions, Updates, Publishing, Getting started, the pack format and the index of the docs.
- **Tests**: `test/shots.test.mjs`, `test/screenshots.test.mjs` and `test/release.test.mjs`; the examples test covers the three new examples; the library index and the website are tested with pictures.

**Changed**

- **A-level revision planner 1.3.0** (format 6, needs OpenTick 0.11.0): the **Subjects** now come from the person's **Classes** by themselves (a *Keep in step* rule on Subjects), and the Topic tracker, Revision timetable and Exams and deadlines take their subject from the class that is chosen and follow a rename. This is the part that was missing before: the pack could not fetch the subjects from the classes.
- **The update screen** of OpenTick lists what an update does to a pack's panels (a new panel, code that changed and is switched off until it is turned on again, a panel that is gone) and drawing kit.
- **A pack that names a section such as `focus` or `drawings` is format 6**, in the app and in the library's checks. Before, it was counted as an older format, and an older OpenTick would have added the pack and quietly left that part out.
- **Publishing**: the publish workflow now checks the packs first, builds OpenTick, takes the screenshots (with the browser cached between runs) and then builds the site; its time limit is 20 minutes.
- **Documentation**: "a pack is data only" is now "a pack is data, except a panel with code that the person turns on", everywhere it was said.

**The performance check is rebuilt so that it can tell a pack's fault from everything else.** No pack, bundle, code, format or index changes come from this part; it was written before this release and is kept as it was.

**Fixed (the check)**

- **`page.evaluate: TypeError: Cannot set properties of null (setting 'view')` for the A-level revision planner and the Reading tracker was not a fault of either pack, of the check's way of saving, or of the pack format: it was a bug in OpenTick's start-up.** Reading a saved section that has related-record panels (or actions with map keys) ran code that used `const`s of later files before they exist (a *temporal dead zone* `ReferenceError`, in OpenTick's `packapi.js`: `pkaRelOk` and `PKA_MAPKEY`). OpenTick's `load()` swallows that error and starts from the sample data, so the section the pack had just installed was gone after the reload, `xsById(id)` returned `null`, and the check's own `s.view = view` threw. (A second, ordinary edit in OpenTick would then have saved the sample data over the person's real data.) The check now reads the app's own log, reopens the app from what it saved and compares, and reports this as **❔ inconclusive, caused by OpenTick**, quoting the `ReferenceError`; it never reaches the drawing step with a section that is not there. The fix in OpenTick is small and is delivered separately (not part of this repository).

**Changed (the check)**

- **Three kinds of result are kept apart.** ❌ *fail* only when the pack is the cause (OpenTick refuses its file, it throws or goes online only when installed, it draws nothing, a measured limit is over in most of the runs). ❔ *inconclusive* when something else is the cause, and it says which: OpenTick (it cannot read back what it saved; it shows an error with no pack installed), the test machine or browser (a crash, a timeout, numbers too unsteady to judge), or the check itself (an unexpected exception). An error the app also makes without the pack is never put on the pack. `scripts/perf.mjs` exits 0 (all conclusive, none failed), 1 (a pack failed), 2 (the script broke) or **3 (nothing failed, something is inconclusive**; `--allow-inconclusive` makes it 0).
- **Realistic data.** Before measuring, the pack is filled the way a person fills it (seeded, so the same every time, and built from what the pack itself defines, with nothing that knows a pack by name): up to 100 entries per section (about 300 per pack), values that fit each field and its rules, references to other records, your own 250 tasks and 80 notes, related records linked to entries, buttons pressed (including the ones that make, edit or delete records), extra fields filled in. The app is then closed and reopened from what it saved and must come back with the same data.
- **Rendering is timed to completion, not only to the end of the JavaScript:** `render()` plus a forced layout plus two animation frames. A new check, *Opening an entry*, opens an entry with its related records and buttons.
- **Desktop and phone-sized screens** (1280×800, and 390×844 with touch at twice the resolution), each with its own result; the worst one decides, and the report shows both.
- **More reliable numbers:** start-up is measured in pairs (with and without the pack) that take turns to go first, after the page has settled (not after a fixed wait); several page loads with the order of drawing rotated; medians; a limit fails only when the median *and* at least three runs in four are over it; extra pairs are added (and all of them used) when a start-up result is over its limit or unsteady. A pack cannot make the app faster, so a negative difference is shown as 0 and the raw figure is kept.
- **Three ⚠️ levels are raised; every ❌ level is unchanged** (`perf-budget.json`): drawing a section for the first time 250 → 400 ms, redrawing it 150 → 350 ms, extra start-up time 80 → 150 ms. The first two used to be measured on a handful of sample entries and only until the JavaScript finished; they are now measured with up to 100 entries in the section and until the browser has had a frame to show the result, which on every library pack costs several times more (about 150–300 ms at 4× slower, against about 13 ms before) for reasons that are the app's drawing, not a pack's. Start-up is now measured with the pack's entries and your own 250 tasks and 80 notes in the app, and two identical starts of the same app differ by about ±70 ms on a shared machine, so 80 ms could not be told from nothing. Left alone, nearly every pack with a section would have shown ⚠️. A theme is judged on what it costs *beyond switching to a built-in theme on the same page*, and every render time has the two animation frames' own time (about 33 ms, measured on the same page) taken off.
- **CPU and memory are defined** in every report and in `report/perf.json`: CPU is the page's main-thread busy time (Chrome's `TaskDuration`) with the processor slowed down; memory is the JavaScript heap after two forced garbage collections.
- **Bundles are measured** too, installed whole (and the validation step hands the check the bundles that changed and those that hold a changed pack). The time the whole check may take is limited (`--minutes`, 21 by default), so a 30-minute job is never what ends it.
- Tests: `test/perf-stats.test.mjs` (statistics, classification, data volume, report words, no browser) and a rewritten `test/perf.test.mjs` (real pack and bundle on both screen sizes; an app that is broken without any pack, or cannot read back its data, is inconclusive and not the pack's fault; exit codes).

**Not changed**

- Every other pack and bundle: they use nothing new, so they keep their format, version and code. Pack codes (`scripts/lib/codes.mjs`) do not change.
- The index format (`"format": 1`). The rows only gain keys, and apps from before 0.11.0 ignore what they do not know.
- The website still has no analytics, cookies or third-party scripts; a picture is one small image from the library's own address.

**What was not verified where this was written:** the Release workflow and the screenshots step of the publish workflow could not be run on GitHub from here (their scripts, the throw-away-repository test and the screenshots on all 18 packs and bundles were run locally); the screenshots are taken at desktop size only; and the sandbox of panels with code was tested in Chromium only.

## 1.4.0

For OpenTick 0.10.2. **Pack format 5 is added; nothing published changes.** Every pack and bundle published as 1.3.0 keeps its format, its code and its version, and works exactly as before. The index format is unchanged.

**Added**

- **Pack format 5: read and write every section** (OpenTick 0.10.2). Packs can now reach Classes, Lessons, Lesson times, Time zones, Templates, Task lists, Weekly slots and Contacts, and can write (not only read and link) Habits, Projects and Countdowns, always permission by permission. New actions (`create_record`, `edit_record`, `update_linked`, `delete_record`), related panels that show a whole section, the records scope `all` (never ticked for the person), the capability `delete_records`, references to the new sections, and the task fields `kind` and `class`. Contacts stay fenced: the name only, with every other field a personal detail the person must allow on its own. See [Format 5](docs/format-5.md).
- A **format 5 example**, `docs/examples/example-classes.json` (homework that points at a class, shows the timetable and adds a homework task to Classes), tested against a real OpenTick on every change.
- Tests of the new A-level planner parts against a real OpenTick (`test/a-level-classes.test.mjs`).

**Changed**

- **A-level revision planner 1.1.0** (format 5, needs OpenTick 0.10.2): an optional *Class in your timetable* field on Subjects and on Exams and deadlines, a *Your timetable* panel on each subject, and an *Add as an exam in Classes* button that makes an exam task of that class. Every new permission is optional, narrow (the lesson panel reads when and where, and nothing else), and the pack can never change a class or a lesson. Everything the pack already did is unchanged, and an update keeps every entry.
- Documentation: [Permissions](docs/permissions.md) lists every target and the scope `all`; [Format 4](docs/format-4.md) now says correctly that Contacts became reachable in format 5, and that an older OpenTick opens a newer pack with a warning and the parts it knows (it does not refuse it).

**Not changed**

- Study planner and every other pack: they do not use anything new, so they keep their format and version.

## 1.3.0

For OpenTick 0.10.1. Pack files, pack codes, the pack format and the index format are **unchanged**: everything published as 1.2.0 keeps working, with the same codes and versions. What is new is optional and needs the service in [`usage/`](https://github.com/JebbyCodes/OpenTick-Packs/blob/main/usage/README.md) to be deployed (see [`docs/service.md`](docs/service.md)); without it the website behaves as before and shows no figures, stars, sign-in or report button.

**Added**

- **Downloads and installs, and sorting by them.** The website's *Download* button goes through the service, which counts it (once per visitor per day) and passes you on to the file; OpenTick, if the person turned on *Pack usage counts*, says once per pack per device that a library pack was added (pack, version and a random code, nothing else). Cards and pages show *Downloads*, *Installs* and *Uses* as three separate numbers, labelled for what they are, and the list can be sorted by *Most installed*, *Most downloaded*, *Most used* and *Top rated*. With no service there is no number, never a zero.
- **Ratings and reviews.** One to five stars and an optional comment of up to 1,000 characters, one per account per pack or bundle, readable by everyone, plain text only. A review with a link or repeated text is held; three different readers reporting a review hold it; the maintainer, with a moderator token, can set a review to `ok`, `held` or `removed`. A person can delete their own review and their whole account at any time.
- **Optional sign-in by pairing a device.** No password, no e-mail address and no use of the person's sync account: the website shows a short code and an *Open in OpenTick* link; OpenTick shows who is asking and what is sent, makes a key on the device that cannot be exported, and proves it holds it. After that, everything OpenTick sends is signed, refused if old, repeated or changed. The website can then show which library packs a person already has (only if they switch *Share installed packs* on in OpenTick), and it works the same with encrypted sync because it does not use synced data. Linked devices can be removed on the website or in OpenTick.
- **Report a problem** on every pack and bundle (on the website and in OpenTick): a category, an optional description and, only if left ticked, the OpenTick version, the platform, the pack format and the pack's own warnings. The service creates a public issue in this repository; a *security* report is kept private and the person is pointed to GitHub's private vulnerability reporting. If GitHub cannot be reached the report is kept and sent later.
- **Open in app / Open in website.** *Open with app* sits beside *Copy code* (it opens OpenTick with the code filled in and nothing else); OpenTick's pack screens have *Open on the website*.
- **Light, dark and system themes** on the website (following the system by default, a choice remembered on the device), and a `?low` low-resource mode: no animation or background effects, long lists shown 24 at a time.
- **“I know what I’m doing: hide these steps”** for the three tutorial steps at the top of the website, with a link to show them again; remembered on the device only.
- **Documentation:** [`docs/service.md`](docs/service.md) (what the service does, keeps, cannot know, its limits and its protocol), a rewritten [privacy policy](legal/privacy.md), and updated `README.md`, `MAINTAINING.md` and `usage/README.md` in the repository.

**Changed**

- The index publishes the service's address as `"service"` (and, for apps from before 0.10.1, as `"usage"`: the same address). The repository variable is still called `USAGE_URL`.
- Updates to a pack or bundle already in the library now get exactly the same checks as a new one (the pull-request check compares against the published version as well as validating the file).
- The service needs `SESSION_PEPPER` (at least 16 characters) for everything that hashes; without it those routes answer "not set up yet" and nothing is hashed without a salt.

**Not changed**

- Opening a page is still not counted, logged or remembered; the website still has no analytics, cookies or third-party scripts; the pack codes, the licence list, the size and performance limits.

**What was not verified where this was written:** a deployment on Cloudflare (the Worker runs on a real SQLite database through a D1-shaped adapter in the tests, not on Cloudflare's runtime), a live GitHub issue being created, and a real OpenTick desktop or mobile app (the app side is tested in its own harness and in Chromium). The first things to do after deploying are in `usage/README.md` in the repository.

## 1.2.0

For OpenTick 0.10.0 and pack format 3. Everything from 1.1.0 keeps working: format 1 and 2 packs are read as before, and their versions and codes are untouched.

**Added**

- **Packs that update in place.** Raising `version` and publishing the file is now the whole of an update: OpenTick matches the new version to what the person has by each part's stable `key` (sections, fields, entries, buttons, field sets, icon sets), keeps what they typed, and adds nothing twice. Update checks in OpenTick are off by default and send nothing about the person. See [Updates](docs/updates.md).
- **Pack format 3.** `extends` (extra fields on every task or note), `buttons` (quick buttons), `icons` (icon sets), a section's `ui` (its own look) and a theme's `css` and `options` (sliders, switches, choices, colours). `requires: { "app": "0.10.0" }` tells OpenTick which version a pack was made for: a newer pack shows a warning and the person can still go on.
- **Icon packs**, from SVG and other scalable drawings only, with a folder workflow: the drawings live in `sources/<id>/` and `npm run icons` compiles them into `packs/<id>.json`. `npm run icons:check`, and the library's check, fail if the two differ.
- **Bundles** (`bundles/<id>.json`): a list of packs installed with one code, each part optional if the author says so. A bundle holds no data of its own, and each pack installs as itself.
- **Nine new packs, and two bundles**, that show what packs can do: `studio-themes`, `terminal-themes` and `high-contrast` (themes with options; the last meets a 7:1 contrast), `project-board` and `recipe-box` (sections with their own look), `planning-fields` (extra fields on tasks and notes), `quick-capture` (quick buttons that open a section of its own), `soft-icons` and `food-icons` (icon sets). The bundles are `focus-kit` and `kitchen-kit`.
- **Documentation** for every kind of pack in [`docs/`](docs/README.md): the format, sections, look, themes, task fields, buttons, icons, bundles, permissions, updates and publishing.
- **A website with the pages a library needs:** the documentation, a [privacy policy](legal/privacy.md), [terms](legal/terms.md), an [accessibility statement](legal/accessibility.md), [licences](legal/licences.md) and [how to report a problem](legal/report.md), an animated background like the app's (it can be turned off, and it stays still for people who ask their device for less motion), the library's version number in the footer, and bundles and the new kinds of pack in the browser.
- **Checks for the new kinds.** `scripts/validate.mjs` reads bundles and compiled icon packs, refuses a pack whose `format` is lower than what it uses, and allows an outside pull request to change `bundles/` and an icon pack's SVG files as well as `packs/`.

**Changed**

- `CONTRIBUTING.md`, `SECURITY.md`, `MAINTAINING.md` and `README.md` describe all of the above.
- The website's pages are built from Markdown by `scripts/build-site.mjs`.

**Not changed**

- The index format (`"format": 1`) only gains a `bundles` list; OpenTick versions that do not know it ignore it.
- The pack codes, the licence list, the size limit and the performance limits.

## 1.1.0

**Added**

- **Reading tracker** (`packs/reading-tracker.json`, code `QD6V-T1VX`), a pack that shows what OpenTick 0.9.1 packs can do: book details, progress with an automatic percentage, fields that appear with the reading status, reminders (a day before and on a finish-by date, an optional daily and an optional weekly one), optional reading tasks and notes through permissions asked for one at a time and cut down to titles, summaries and the pack's own tasks, and starter entries from public-domain books. It needs OpenTick 0.9.1 or later (pack format 2), and because the library's checks run against OpenTick's `main`, **OpenTick 0.9.1 has to be on `main` before this change is merged here**, or the check on this pack fails. Its test, `test/reading-tracker.test.mjs`, runs the real file in OpenTick, including a second device through the real encrypted sync file.
- **Optional usage figures.** The website can show "Used N times" and a "Most used" sort, from people who turned on *Pack usage counts* in OpenTick (off by default). It needs the small service in `usage/`, which has to be deployed by the maintainer; until it is, the website shows no figures at all and OpenTick sends nothing. See `MAINTAINING.md`.
- Guidance in `CONTRIBUTING.md` and `MAINTAINING.md` for packs that ask for permissions: the checks do not judge how much access a pack asks for, so a person reads that part of every pull request.

**Changed**

- `README.md` no longer says a pack cannot read anything you have: it can *ask*, and nothing is allowed unless the person ticks it.

**Not changed**

- The pack format (`"format": 1` or `2` in a pack) and the index format (`"format": 1`). Existing packs, their versions and their codes are untouched.
