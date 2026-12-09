# Making packs

A **pack** is one small file that adds something to OpenTick: a ready-made section, a theme, a set of icons, extra fields on tasks and notes, or quick buttons. A **bundle** is a short list of packs that belong together. Both have a **code** that people type into OpenTick, and both can be updated in place.

This is the complete reference. Nothing here needs code: a pack is *data*. OpenTick does all of the drawing, in the colours of whatever theme the person has chosen, which is why a pack can have a look of its own and still never break the screen.

## What a pack can hold

| Part | What it does | Page |
| --- | --- | --- |
| `sections` | A whole section with its own fields, views, starter entries, actions and reminders. As powerful as the sections built into the app. | [Sections](sections.md) |
| `ui` (inside a section) | The section's look: accent, corners, density, header, summary tiles, card layout, a board. | [Look](look.md) |
| `themes` | Colours, optional extra CSS, and options (sliders, switches, choices) that the person can adjust. | [Themes](themes.md) |
| `extends` | Extra fields on every task or every note, and what you type in them. | [Task fields](task-fields.md) |
| `buttons` | Round quick buttons that add a task, start a note, add an entry, start the timer or open a section. | [Buttons](buttons.md) |
| `icons` | Icon sets in SVG that redraw the app's icons and add new ones for the pickers. | [Icons](icons.md) |
| `permissions` | What the pack may do with Tasks, Notes, reminders and so on, asked for one at a time. | [Permissions](permissions.md) |
| `reference` fields, `slots` | Entries that point at other entries, at built-in records, or at a section the person chooses (format 4). | [Format 4](format-4.md) |
| the other sections, read and write (format 5) | Targets for Classes, Lessons, Contacts, Habits, Projects and more; actions that create, edit and delete records; panels that show a whole section; the scope `all`. Always permission by permission. | [Format 5](format-5.md) |
| a bundle | A list of packs, installed with one code, each part optional if you like. | [Bundles](bundles.md) |

A pack can hold several of these at once. A study pack might bring a section, a theme and a button, all in one file.

## The file

```json
{
  "opentick": "pack",
  "format": 3,
  "id": "study-planner",
  "name": "Study planner",
  "version": "1.0.0",
  "author": "Your name",
  "description": "Courses, deadlines and revision in one place.",
  "license": "CC0-1.0",
  "requires": { "app": "0.10.0" },
  "tags": ["study", "school"],
  "sections": [],
  "themes": [],
  "extends": [],
  "buttons": [],
  "icons": []
}
```

Every part is optional, but a pack must hold at least one thing. See [The pack format](pack-format.md) for every top-level key, the format numbers and the limits.

## Where to start

1. **[Getting started](getting-started.md)** makes a first pack in a few minutes, using OpenTick itself to write most of the file.
2. **[The pack format](pack-format.md)** is the map: what each key means and what the app does with a mistake.
3. Pick the page for the part you want to build.
4. **[Updates](updates.md)** explains how a new version of a pack replaces the old one without losing what people have typed.
5. **[Publishing](publishing.md)** covers the library, the automatic checks, the licences and the review.
6. **[The library service](service.md)** says what the download and install numbers, ratings, sign-in and problem reports are, what they keep and what they cannot know.

## Ideas that keep a pack good

- **Small beats clever.** A pack with six well-chosen fields is used; one with twenty is not.
- **Keys never change.** Give every section, field and entry a stable `key` and never rename one, so that an update lines up with what people already have.
- **Ask for as little as you can.** Most packs need no permission at all. See [Permissions](permissions.md).
- **Look at it in a light and a dark theme.** A pack's look is mixed into the person's theme, so it adapts, but you should still check.
- **No personal details** in example entries, ever.

## Examples to read

Every pack in the library is a working example. Good ones to open first:

- [`studio-themes`](../packs/studio-themes.json), [`terminal-themes`](../packs/terminal-themes.json) and [`high-contrast`](../packs/high-contrast.json) for themes with options.
- [`project-board`](../packs/project-board.json) and [`recipe-box`](../packs/recipe-box.json) for sections with their own look.
- [`planning-fields`](../packs/planning-fields.json) for extra fields on tasks and notes.
- [`quick-capture`](../packs/quick-capture.json) for quick buttons that open a section of their own.
- [`reading-tracker`](../packs/reading-tracker.json) for actions, related tasks, reminders and permissions.
- [`soft-icons`](../packs/soft-icons.json) and [`food-icons`](../packs/food-icons.json) for icon sets, with their SVG files in [`sources/`](../sources).
- [`focus-kit`](../bundles/focus-kit.json) and [`kitchen-kit`](../bundles/kitchen-kit.json) for bundles.
