# Format 6: panels, drawing, a fuller theme and more sections

> **Early stage.** Packs are still changing quickly, and updates made at this stage **may introduce breaking changes**. Format 6 is new in OpenTick 0.11.0: expect small corrections to it before it settles. Keep your pack's `version` and `requires.app` honest, and read the [changelog](../CHANGELOG.md) before you update a pack you published.

Format 6 (OpenTick 0.11.0) is the biggest step since format 3. A pack can now:

| What | Where it is explained |
| --- | --- |
| **Draw its own things inside the app**, such as the real Focus timer on top of the Focus page, a live list of tasks on the Tasks page, or a small panel with its own code | [Panels](panels.md) |
| **Bring things for drawing**: colour palettes, papers and stencils for the drawing editor in notes, and a *Drawings* section it can read and write | [Drawing](drawing.md) |
| **Change much more than colours in a theme**: typeface, sounds, layout, the look of Glass, the colours of the words typed into a task, and the colours new drawings start with | [Themes](themes.md#more-than-colours-format-6) |
| **Reach every section**: ten more sections are now offered to permissions, actions, related panels and references (Focus timer, Calendar, Statistics, History, Boards, Days off, Drawings, Attached files, Tags and Settings) | [Sections](sections.md#the-sections-a-pack-can-reach-format-6) and [Permissions](permissions.md) |
| **Keep a section in step with another** (every class becomes a subject entry, and renaming the class renames the entry) | [Sections](sections.md#keeping-a-section-in-step-format-6) |

Pictures of every pack in the library (the *screenshots*) are not a part of the pack file at all: the library takes them for you. They are explained in [Screenshots](screenshots.md).

Three complete examples, tested against a real OpenTick on every change, are in [`docs/examples/`](examples/):

- [example-panels.json](examples/example-panels.json): the Focus timer, a list of tasks and a panel with code.
- [example-drawing.json](examples/example-drawing.json): a palette, a paper, a stencil and a panel that shows the stencil.
- [example-theme.json](examples/example-theme.json): a Glass-based theme with a font, a sound, a layout and colours for keywords and drawings.

## Should my pack say 6?

Use format 6 **only if you use something on this page**. If you do not, keep the lower number: the library refuses a pack whose `format` is lower than what it uses, and an older OpenTick would show a warning for a pack that says a higher number than it needs, for nothing. OpenTick works the number out from what the pack holds. A pack is format 6 as soon as it has any of:

- a `panels` list;
- a `draw` kit (palettes, papers or stencils);
- a theme with any of `font`, `sounds`, `layout`, `glass`, `kw` or `draw`;
- a section with a `sync` rule;
- a permission, action, related panel, reference field or `sync` rule that names `focus`, `calendar`, `stats`, `history`, `boards`, `daysoff`, `drawings`, `files`, `tags` or `settings`.

## What an older OpenTick does with a format 6 pack

An OpenTick before 0.11.0 **opens a format 6 pack with a warning and keeps only the parts it understands**. It does not break: the sections, fields, entries, colours and permissions it knows are added, and panels, drawing kits, theme extras, `sync` rules and the new sections are left out. Say which OpenTick the pack was made for in `requires`:

```json
"requires": { "app": "0.11.0" }
```

The app then tells the person, before they add the pack, that their OpenTick is older. See [Updates](updates.md#when-the-versions-do-not-match).

## What stays the same

- **A pack is still data, with one exception.** Everything in this page except a *panel with code* is data that OpenTick checks against fixed lists and limits and then draws or applies itself. The single kind of code a pack can carry is a [panel with code](panels.md#panels-with-code), and it is **off until the person turns it on**, runs in a sandbox with no internet, and can only reach the app through the same [permissions](permissions.md) as everything else.
- **Permissions are still asked, one capability at a time, and still denied by default.** A panel that shows the Focus timer needs `focus.view_record_summary` for the fields it shows; a panel's button that starts the timer needs `focus.update_specific_fields` for `running`. Without them the panel says so and offers a button to review the permissions.
- **Everything is still checked.** A theme's fonts, sounds and numbers are cut to lists and ranges, a stencil is rebuilt from an allow-list of shapes, and anything that does not fit is dropped with a warning. The library's checks require **no warnings**.
- **Nothing leaves the device.** A panel cannot contact any server, and the pictures the library shows are made by the library (see [Screenshots](screenshots.md#privacy)).

## Limits added in format 6

| What | Limit |
| --- | --- |
| Panels | 6 per pack; 80 to 900 px high; `html` and `css` up to 40 KB each, `js` up to 100 KB |
| Embed list | `records` shows up to 20 records and 4 fields |
| Draw kit | 12 palettes (4 to 24 colours each), 12 papers, 40 stencils (up to 400 strokes each, a page 16 to 4,000 px wide and high) |
| Theme fonts | 2 embedded font files, about 180 KB each, woff2, woff, ttf or otf |
| Theme sounds | up to 8 notes per sound; 40 to 5,000 Hz; 0.03 to 1.5 s long |
| Keep in step | 4 rules per section |

The library keeps its own, stricter limit on the file: 400 KB, as before. A pack that embeds a font will usually be close to it, so embed only one.

## Updating a format 6 pack

As in [Updates](updates.md): keep every key. Two things are new:

- **A panel's code is allowed for exactly the code that was allowed.** If an update changes the `html`, `css` or `js` of a panel, the person has to turn the panel on again. Changing only its `name` or `place` does not reset anything.
- A **new permission, or a wider scope, in an update is asked for separately**, as always. A new panel that needs a permission shows the reason on the panel until the person has decided.
