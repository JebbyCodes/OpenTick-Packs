# Changelog

The pack library's own version (`package.json`). It is separate from OpenTick's version and from the pack **format** (`"format"` in a pack and in `index.json`): neither of those changes just because this number does.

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
