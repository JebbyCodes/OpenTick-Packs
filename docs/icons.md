# Icons

An icon pack carries **icon sets**: drawings in SVG that redraw OpenTick's own icons, and new icons for the pickers used by tasks, lists, projects, notes and sections. Only scalable vector drawings are accepted.

```json
"icons": [
  { "key": "soft", "name": "Soft lines", "style": "stroke", "weight": 1.5, "round": true, "viewBox": "0 0 24 24",
    "replace": { "bold": "<svg viewBox=\"0 0 24 24\"><path d=\"M7 5h6a3.5 3.5 0 0 1 0 7H7z\"/><path d=\"M7 12h7a3.5 3.5 0 0 1 0 7H7z\"/></svg>", "plus": "M12 5v14M5 12h14" },
    "add": { "sprout": "<svg viewBox=\"0 0 24 24\"><path d=\"M12 20v-8\"/><path d=\"M12 12C12 8 9 6 5 6c0 4 2 6 7 6z\"/></svg>" } }
]
```

| Key | Meaning |
| --- | --- |
| `key` | The set's id (lower-case letters, digits and hyphens, 24 characters). Keep it stable. |
| `name` | What people see in *Settings → Appearance → Icons* (40 characters). |
| `style` | `stroke` (lines, the default) or `fill` (solid shapes). |
| `weight` | The line thickness for `stroke`: 0.5 to 3, in steps of 0.25 (2 if you leave it out). |
| `round` | Rounded line ends and joins (the default); `false` for square ones. |
| `viewBox` | The coordinate box of the drawings: `"0 0 24 24"` unless you drew them on another grid. |
| `replace` | `{ "<icon name>": drawing }`: OpenTick's own icons, redrawn. Used while the person has chosen this set. The name is one OpenTick already uses (`bold`, `plus`, `bell`, `folder`, `star`…). A name the app does not use changes nothing, and warns. |
| `add` | `{ "<new name>": drawing }`: new icons offered in the pickers. They are available while the pack is installed, whichever set is chosen, and are named `<pack>.<name>`. |

A drawing is either SVG markup or just the **path data** of a single path (`M12 5v14M5 12h14`). A set holds up to 300 icons, each at most 6,000 characters, with names of lower-case letters, digits, `-` and `_` (22 characters).

## What is accepted

OpenTick never inserts what a pack wrote. It reads each drawing and **writes it again from an allow-list**: the shapes `path`, `circle`, `ellipse`, `rect`, `line`, `polyline`, `polygon` and `g`, their geometry, and plain colour and stroke attributes, every value checked against a strict pattern. Scripts, style sheets, links, event handlers, pictures (PNG, JPEG, `data:` images), fonts, filters, gradients, `<use>` and any reference to something outside the drawing cannot get through. If a drawing had parts removed the preview and the library's checks say so, because it may look different from what you drew.

The icon is drawn in the colour of the text around it, so one set works in every theme. Draw with `currentColor` or no colour at all.

## What the person chooses

*Settings → Appearance → Icons* lists the installed sets next to OpenTick's own. Choosing one redraws the app's icons everywhere, including the notes toolbar, and choosing "OpenTick's own" puts them back. Installing an icon pack **changes nothing** until they choose, and an icon pack asks for no permission.

A task, list or note that kept one of a pack's added icons when the pack went away simply shows no icon.

## Working with files: `sources/`

A set of forty drawings is awkward to keep in one JSON file, so an icon pack can be kept as a folder and compiled:

```
sources/<pack-id>/pack.json                       the pack's details and the sets (key, name, style, weight, round, viewBox), without drawings
sources/<pack-id>/<set-key>/replace/<name>.svg    an icon of OpenTick's, redrawn
sources/<pack-id>/<set-key>/add/<name>.svg        a new icon for the pickers
```

```sh
npm run icons          # writes packs/<pack-id>.json for every folder in sources/
npm run icons:check    # fails if a packs/<pack-id>.json is not what its folder compiles to
```

You review and submit the compiled `packs/<pack-id>.json`; the folder is only the comfortable way to work on it. The library's checks run `icons:check`, so the two never drift apart. [`sources/soft-icons`](../sources/soft-icons) is a worked example.

## Good icon sets

- Draw on a 24 × 24 grid with the same weight throughout.
- Check each icon at 16, 20 and 24 pixels.
- Redraw the icons people see most: the check, the bell, the bold button. A set that changes ten icons well beats one that changes a hundred unevenly.
- Add icons that make sense together (a food set, a garden set) so the picker stays tidy.
