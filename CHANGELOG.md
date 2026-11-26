# Changelog

The pack library's own version (`package.json`). It is separate from OpenTick's version and from the pack **format** (`"format"` in a pack and in `index.json`): neither of those changes just because this number does.

## 1.1.0

**Added**

- **Reading tracker** (`packs/reading-tracker.json`, code `QD6V-T1VX`), a pack that shows what OpenTick 0.9.1 packs can do: book details, progress with an automatic percentage, fields that appear with the reading status, reminders (a day before and on a finish-by date, an optional daily and an optional weekly one), optional reading tasks and notes through permissions asked for one at a time and cut down to titles, summaries and the pack's own tasks, and starter entries from public-domain books. It needs OpenTick 0.9.1 or later (pack format 2), and because the library's checks run against OpenTick's `main`, **OpenTick 0.9.1 has to be on `main` before this change is merged here**, or the check on this pack fails. Its test, `test/reading-tracker.test.mjs`, runs the real file in OpenTick, including a second device through the real encrypted sync file.
- **Optional usage figures.** The website can show "Used N times" and a "Most used" sort, from people who turned on *Pack usage counts* in OpenTick (off by default). It needs the small service in `usage/`, which has to be deployed by the maintainer; until it is, the website shows no figures at all and OpenTick sends nothing. See `MAINTAINING.md`.
- Guidance in `CONTRIBUTING.md` and `MAINTAINING.md` for packs that ask for permissions: the checks do not judge how much access a pack asks for, so a person reads that part of every pull request.

**Changed**

- `README.md` no longer says a pack cannot read anything you have: it can *ask*, and nothing is allowed unless the person ticks it.

**Not changed**

- The pack format (`"format": 1` or `2` in a pack) and the index format (`"format": 1`). Existing packs, their versions and their codes are untouched.
