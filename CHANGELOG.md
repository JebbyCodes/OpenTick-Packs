# Changelog

The pack library's own version (`package.json`). It is separate from OpenTick's version and from the pack **format** (`"format"` in a pack and in `index.json`): neither of those changes just because this number does.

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
