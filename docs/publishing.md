# Publishing

The library is its own repository, [OpenTick-Packs](https://github.com/JebbyCodes/OpenTick-Packs). Anyone can send a pack or a bundle: a pull request with one file is enough, and the GitHub website is enough to make it. You do not need to know Git.

## The file

| What | File | Code |
| --- | --- | --- |
| A pack | `packs/<id>.json` | `opentick-pack:<id>` |
| A bundle | `bundles/<id>.json` | `opentick-bundle:<id>` |
| An icon pack's drawings | `sources/<id>/…`, compiled to `packs/<id>.json` | the same as a pack |

The **code** (like `K7QM-3XRD`) is worked out from the id, so it never changes and nothing has to hand codes out. For that reason **a published file is never renamed**: a new name would be a new pack with a new code. The check shows the code in the pull request before anything is merged.

## What the checks look at

**Check packs.** OpenTick's own reader reads your file, and **nothing may need changing**. Also checked:

- the file name matches the `id`, and `version` is like `1.2.3` and **goes up when a published pack changes**;
- the `format` is at least what the pack really uses, and `requires`, if there, looks like `{ "app": "0.10.0" }`;
- the licence is one of `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `ISC` or `Unlicense`, which let everyone use and share it;
- an author, a description of at least one sentence, and one to six lower-case tags;
- the size: under 400 KB;
- themes are readable: text on the background and on the sidebar at least 3:1 (4.5:1 recommended), text on the accent at least 3:1;
- every permission is one OpenTick knows, and every action's permissions are listed;
- text that looks like personal data (an email address, a phone number) is flagged for the reviewer; icons' drawings and theme CSS are not scanned as prose;
- `npm run icons:check`: a compiled icon pack matches its `sources/` folder;
- for a bundle: every pack it lists exists and passes, the file is named after the id, and `version` goes up when it changes.

**Performance check.** The pack is installed into a real OpenTick in a headless browser, once as a desktop window and once as a phone-sized screen, with the processor slowed down about four times (a mid-range phone). Before anything is measured it is filled the way a person fills it: up to 100 entries in each section (about 300 in all for a pack with several sections), your own 250 tasks and 80 notes, related records linked to entries, your buttons pressed, your extra fields filled in. The app is then closed and reopened from what it saved, and compared, in pairs that take turns to go first, with the same app and the same tasks and notes without the pack. Drawing is timed until the browser has had a frame to show it, not only until the JavaScript finished.

| What | ⚠️ look at it | ❌ fails |
| --- | --- | --- |
| Extra start-up time (with the pack's entries and your own tasks and notes in it) | 150 ms | 300 ms |
| Extra memory | 10 MB | 40 MB |
| First time each section is drawn | 400 ms | 900 ms |
| Redrawing a section | 350 ms | 500 ms |
| Elements on the screen in one section | 4,000 | 12,000 |
| Opening an entry (its form, related records and buttons) | 250 ms | 900 ms |
| Switching to one of your themes (beyond what any theme switch costs) | 120 ms | 400 ms |
| Drawing your quick buttons | 30 ms | 120 ms |
| Opening a task with your extra fields | 60 ms | 250 ms |
| Switching on one of your icon sets | 200 ms | 700 ms |

It also fails the pack for **any error** on the page or in the console, for the app trying to **go online**, for a section that **draws nothing**, for a theme that does not really change the colours, for an icon set that changes none of the icons it says it replaces (or adds icons that cannot be used), and for buttons or extra fields that do not show up once the permission they ask for is given. Most packs are far below every limit; if yours is over, too many entries or fields in one section is the usual cause.

**A limit only fails the pack when most of the repeated runs are over it** (a slow moment on a shared machine is not a heavy pack); otherwise the result is **❔ inconclusive**. Inconclusive is also what you get when the check could not tell for a reason that is not the pack's: OpenTick itself cannot read back the data it saved, it already shows an error with no pack at all, or the browser or the machine failed. The comment says which, and an inconclusive result is neither a pass nor a fail of your pack.

Both checks run when you open a pull request and comment with what they found. If one fails, fix the file on the same branch and they run again. On a first pull request from someone new, GitHub asks a maintainer to approve the run first.

## The review

A person reads every pack before it is merged. A pack is accepted when it is:

- **useful** to other people, and honest about what it is;
- **yours**, or shared under a licence that allows it;
- **free of personal data**, advertising, link farms, and anything hateful, sexual or illegal;
- **careful with permissions**: every permission used, optional, as narrow as it can be and explained in plain words.

The review can ask for changes; it is not personal.

## After the merge

The website and `index.json` are rebuilt and the code works in every OpenTick within a few minutes. People who already have an earlier version see that an update exists the next time they check ([Updates](updates.md)).

- **Update:** change the same file and **raise `version`**. The pull request gets every check a new pack gets, and the comment also lists how it differs from the published version (what is gone, what changed type, what new permission it asks for).
- **Take it down:** open a pull request that deletes the file, or use the "A problem with a pack" issue. Its code stops working at the next publish. A bundle that lists the pack has to change first, and the checks say so.

## Try it yourself first

```sh
git clone https://github.com/JebbyCodes/OpenTick.git ../OpenTick      # the checks use OpenTick's own code to read packs
npm install && npx playwright install chromium                        # only the performance check needs the browser
npm run check                                                         # the rules, for every pack and bundle
node scripts/perf.mjs --packs your-pack-id                            # the performance and error check
npm run icons:check                                                   # compiled icon packs match their sources
npm run serve                                                         # the website, at http://localhost:8080
```

`OPENTICK_DIR=/path/to/OpenTick` points at OpenTick if it is not next to this folder.

## Licences

Every pack keeps the licence its author gave it in its `license` field, and the website shows it on the pack's page and on the [Licences](../legal/licences.md) page. The library's tooling and website are public domain under the [Unlicense](https://unlicense.org), the same as OpenTick.
