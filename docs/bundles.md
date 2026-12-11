# Bundles

A **bundle** is a short list of packs from the library that belong together: a theme and the section it was made for, an icon set and a pack of buttons, a theme and the fields that go with it. It has **one code**, so people can install the whole set at once, and they can **tick or untick each pack first**, so they take the theme and leave the section.

```json
{
  "opentick": "bundle",
  "format": 1,
  "id": "focus-kit",
  "name": "Focus kit",
  "version": "1.0.0",
  "author": "OpenTick",
  "license": "Unlicense",
  "description": "A calm dark theme, quick buttons for capture and the timer, and planning fields for your tasks.",
  "tags": ["productivity", "theme", "buttons"],
  "packs": [
    { "id": "studio-themes", "note": "Three themes with sliders" },
    { "id": "quick-capture", "note": "Round buttons for ideas, today's tasks, notes and the timer" },
    { "id": "planning-fields", "note": "Estimate, energy and waiting-on fields on every task" },
    { "id": "soft-icons", "note": "Rounded icons to go with it", "optional": true }
  ]
}
```

| Key | Meaning |
| --- | --- |
| `opentick` | Always `"bundle"`. |
| `format` | `1`. |
| `id` | Lower-case words joined by hyphens. It is the file's name (`bundles/<id>.json`) and the source of the bundle's code. **Never change it.** |
| `name`, `description`, `author`, `version`, `license`, `tags` | The same as for a pack, and held to the same rules in the library. |
| `packs` | 2 to 12 packs, each `{ "id", "note", "optional" }`. `id` is the id of a pack **in this library**. `note` is a short line saying what that pack brings. `optional: true` marks a part that is nice to have rather than the point. |

## What a bundle is, and is not

- A bundle holds **no data of its own**. Installing it installs its packs one by one, as the packs they are: each is fetched from the library with its own checksum, and each updates, switches off and is removed on its own afterwards. OpenTick does not remember the bundle once it is installed.
- It has its **own code**, worked out from its `id` the same way as a pack's, so a bundle and a pack never share one.
- It **cannot** hide anything. A pack that is new, asks for no permission and opens with no warning goes in with the one press of *Install*. A pack that asks for permissions, one the person already has (an update) and one with something to say gets its own look first, exactly as when it is opened alone. **Nothing is ever added that the person was not shown.**

## Rules in the library

The checks insist that:

- every pack in the list exists in the library and passes the rules on its own (so a pack cannot be removed while a bundle still lists it);
- there are between 2 and 12 packs, none listed twice;
- the file is named after its `id`, and `version` goes up when the bundle changes;
- the licence is one the library allows;
- text that looks like personal data is flagged for the reviewer.

A bundle is only a list, but it is measured too: the performance check installs all of its packs together (the way a person who takes the whole bundle gets them), so a bundle is judged on what the packs do to the app side by side. The packs in it are also measured one by one.

## Good bundles

- Pick packs that really work together: a section and the theme made for it, or an icon set and the buttons that use its icons.
- Mark the extras `optional` so people can see what the core is.
- Write each `note` as what that pack does for the person ("Estimate and energy on every task"), not what it is.
- Two to five packs is plenty.

Working examples: [`focus-kit`](../bundles/focus-kit.json) and [`kitchen-kit`](../bundles/kitchen-kit.json).
