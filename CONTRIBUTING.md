# Sharing a pack

A pack is one small file that adds something to OpenTick: a ready-made **section** (a reading list, a plant journal, a study planner…), a **theme**, a set of **icons**, extra **fields** on tasks and notes, or round quick **buttons**. A **bundle** is a short list of packs that belong together. Anyone can send one. It is checked automatically, reviewed, and then published with a **code** that people type into OpenTick.

> **Early stage: updates may introduce breaking changes.** OpenTick Packs is still evolving quickly. Until a 2.0 release, a new version can change the pack format, the permission names, the code format, the library index or what a section, theme or bundle looks like, without a long deprecation period. A pack that works today may need updating, or stop working, after an update: read the [changelog](CHANGELOG.md) before updating, and pin the versions you depend on.

You do not need to write code, and you do not need to know Git: the GitHub website is enough.

The complete reference, one page for each kind of pack, is in **[docs/](docs/README.md)**. This page is the short route from "I made something" to "it is in the library".

## 1. Make the pack

- **In OpenTick.** Build your section (fields, a few example entries, the view) or a theme in *Settings → Appearance*, then *Settings → Sections & packs →* **Export** and pick what to include. You get a `.json` file. [Getting started](docs/getting-started.md) walks through it.
- **By hand.** Start from one of the packs in [`packs/`](packs) and read the page for the part you are building: [sections](docs/sections.md), [look](docs/look.md), [themes](docs/themes.md), [task and note fields](docs/task-fields.md), [buttons](docs/buttons.md), [icons](docs/icons.md), [permissions](docs/permissions.md).
- **A bundle** is a short file of its own: see [Bundles](docs/bundles.md).

Fill in the top of the file:

| Field | What to put |
|---|---|
| `id` | Lower-case words joined by hyphens, at most 40 characters: `study-planner`. **It is the file's name** and it never changes (the pack's code is worked out from it). |
| `name` | What people see: "Study planner". |
| `version` | `1.0.0`. Raise it every time you change the pack. |
| `author` | Your name or username. |
| `description` | One sentence on what it is for (at least 10 characters). |
| `license` | One of `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `ISC`, `Unlicense`: it must let everyone use and share the pack. |
| `tags` | One to six lower-case topics, so people can find it: `["study", "school"]`. (Only the library uses these.) |
| `homepage` | Optional: a link to you or the pack. |

Entries in a pack are **examples** that show how the section is meant to be used: keep them few, and never put anyone's real details in them.

**Ask for as little as you can.** Most packs need no permission. When a pack works with Tasks, Notes or reminders, the person using it decides what it may do, so:

- ask only for what your actions, panels, reminders, buttons and fields use. The check refuses a pack whose actions need a permission it does not list;
- make every permission optional (`"required": false`) and make the pack useful without any of them;
- narrow each one: list the `fields` it needs (task titles, not whole tasks), and use `"records": "pack-created"` when it only has to touch what it made itself;
- never ask for `view_record_details`, `list_records`, `update_specific_fields` or the delete permissions unless the pack truly cannot work without them, and say why in `reason`, in words the person will understand.

The automatic checks confirm that OpenTick reads the file as written. They do **not** judge whether the permissions are sensible, so a person reads that part of every pull request.

**An icon pack** is drawn as SVG files, one per icon, in [`sources/<id>/`](docs/icons.md#working-with-files-sources), and compiled into `packs/<id>.json` with `npm run icons`. Both go in the pull request, and the check fails if the compiled file is not what the folder makes.

## 2. Send it

**With just the website:**

1. Open the [`packs` folder](https://github.com/JebbyCodes/OpenTick-Packs/tree/main/packs) (or `bundles`) → **Add file → Create new file**.
2. Name it `packs/your-id.json` (the same as the pack's `id`) and paste the contents.
3. **Commit changes… → Propose changes → Create pull request.**

**With Git:** fork, add `packs/your-id.json` (or `bundles/your-id.json`), push, open a pull request.

**Only change files in `packs/` and `bundles/`**, plus the SVG files and `pack.json` of an icon pack in `sources/<id>/`. A pull request from someone who does not maintain the library that touches anything else is refused by the check.

## 3. The checks

Two automatic checks start by themselves and comment on your pull request. If one fails, the comment says what to change; fix it on the same branch and the checks run again.

**Check packs.** OpenTick itself reads your file, and nothing may need changing. Also checked: the file name matches the `id`; a valid `version`, `license`, `author`, `description` and `tags`; the `format` is at least what the pack uses; the size (400 KB at most); the code your pack will get (shown in the comment, and fixed once published); themes are readable (text against the background is at least 3:1, and 4.5:1 is recommended); a compiled icon pack matches its `sources/` folder; every pack in a bundle exists; and a flag for the reviewer if it looks like it contains an email address or a phone number.

**Performance check.** Your pack is installed into a real OpenTick in a headless browser, with the processor slowed down about four times (a mid-range phone), and compared with the same app without it. It fills the pack with realistic data first (many entries, your own tasks and notes, related records, your buttons pressed) and measures, on a desktop-sized and a phone-sized screen, start-up time, memory, drawing a section the first time and again, the size of a section on the screen, opening an entry, and switching to one of your themes. It fails the pack for **any error**, for the app trying to **go online**, for a section that **draws nothing**, and for a theme that does not really change the colours. The limits are in [Publishing](docs/publishing.md#what-the-checks-look-at). Most packs are far below every one; if yours is over, too many entries or fields in one section is the usual cause. If the check cannot tell (OpenTick or the test machine got in the way, not your pack), it says **❔ inconclusive** and why, instead of failing you.

## 4. Review

The maintainer reads every pack before it is merged. A pack is accepted when it is useful to other people, is yours (or is shared under a licence that allows it), has no personal data, is not an advertisement or a link farm, is not hateful, sexual, or illegal, describes itself honestly, and asks for no more permission than it needs. Review can ask for changes; it is not personal.

When it is merged, the website and the index are rebuilt and **the code works in every OpenTick within a few minutes**.

## Updating or removing a pack

- **Update:** change the same file and **raise `version`** (the check insists). Keep every `key` as it was, so that people's own entries line up with the new version. People who already have the pack see that there is a new version and update in place; nothing is duplicated ([Updates](docs/updates.md)). An update gets the same checks as a new pack, plus a comparison with the published version (removed or renamed keys, changed field types, new or wider permissions, new slots and links); the comment on your pull request lists what it found, and a reviewer decides.
- **Remove:** open a pull request that deletes the file, or use the "A problem with a pack" issue. Its code stops working. A bundle that lists the pack has to change first, and the checks say so.

## Trying it yourself first

```sh
git clone https://github.com/JebbyCodes/OpenTick.git ../OpenTick      # the checks use OpenTick's own code to read packs
npm install && npx playwright install chromium                        # only the performance check needs the browser
npm run check                                                         # the rules, for every pack and bundle
node scripts/perf.mjs --packs your-pack-id                            # the performance and error check (it builds OpenTick; takes a few minutes)
npm run icons                                                         # icon packs only: compile sources/ into packs/
npm run serve                                                         # the website, at http://localhost:8080
```

`OPENTICK_DIR=/path/to/OpenTick` points at OpenTick if it is not next to this folder.

## Licence

The library's tooling, website and logo are public domain (the Unlicense), the same as OpenTick. Every pack keeps the licence its author gave it in its own `license` field.
