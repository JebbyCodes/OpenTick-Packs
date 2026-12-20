# Themes

A theme is a set of colours, optionally some extra CSS, and optionally **options**: sliders, switches, choices and colour pickers that the person adjusts in *Settings → Appearance*.

```json
{
  "name": "Midnight ink", "base": "dark",
  "vars": { "--bg": "#12141c", "--side": "#0e1016", "--text": "#e6e8f0", "--acc": "#7c9cff", "--on-acc": "#0c1020" },
  "options": [
    { "id": "round", "label": "Corner roundness", "type": "range", "min": 0, "max": 20, "step": 1, "def": 10 },
    { "id": "compact", "label": "Tighter rows", "type": "toggle", "def": false }
  ],
  "css": ".task, .card { border-radius: calc(var(--opt-round) * 1px); }\n.task { padding-block: calc(9px - var(--opt-compact) * 4px); }"
}
```

## Colours

`base` is the built-in theme that supplies every variable you leave out: `dark` or `light`, or (from OpenTick 0.11.0) any of `gruvbox-dark`, `gruvbox-light`, `nord`, `solarized-dark`, `dracula`, `glass` or `glass-dark`. Leave it out and OpenTick picks `dark` or `light` from your `--bg`. `vars` may use only these variables, and a theme must set at least `--bg`, `--text` and `--acc`:

| Variable | Used for |
| --- | --- |
| `--bg` | the page |
| `--side` | the sidebar and panels |
| `--card` | cards and blocks |
| `--text`, `--muted` | main and quiet text |
| `--line` | borders |
| `--hover`, `--sel` | hovered and selected rows |
| `--acc`, `--on-acc` | the accent and text on the accent |
| `--red` | overdue and danger |
| `--p1`, `--p2`, `--p3` | low, medium and high priority |
| `--shadow` | the shadow of dialogs |

A value is a colour (`#rgb`, `#rrggbb`, `rgb()`, `rgba()`, `hsl()`) or, for `--shadow`, a box-shadow of at most 80 characters. Anything containing `url`, `var(`, `import`, `expression` or `javascript` is refused.

The library checks that a theme is readable. Text on the background and on the sidebar must reach **3:1** and 4.5:1 is recommended, text on the accent (`--on-acc` on `--acc`) must reach 3:1, and `--muted` should reach 3:1 on the background. The [High contrast](../packs/high-contrast.json) themes reach 7:1 for every text colour on every surface, which is a good target for a theme meant for accessibility.

## Options

At most 12 per theme. Each is `{ "id", "label", "type", "def" }`, and the theme's CSS reads the value as a variable.

| `type` | Also needs | Reaches your CSS as |
| --- | --- | --- |
| `range` | `min`, `max`, `step` | `--opt-<id>`: a number (use `calc()`); `def` is the starting value |
| `toggle` | | `--opt-<id>` is `1` or `0`, and the attribute `data-opt-<id>="on"` or `"off"` is set on `<html>` |
| `choice` | `choices`: at least two lower-case words | `--opt-<id>` is the chosen word, and `data-opt-<id>="word"` is set |
| `color` | | `--opt-<id>`: `#rrggbb` |

`id` is lower-case letters, digits and hyphens (24 characters, starting with a letter). `label` is 40 characters.

## Extra CSS

`css` is ordinary CSS for anything a colour cannot do: corners, spacing, borders, a font, a glow. OpenTick **cleans** it and **fences it in**:

- Every rule is scoped to `html:root[data-custom="<theme>"]`, so it applies only while the theme is chosen and cannot leak into any other theme. You write plain selectors (`.task`, `body`, `:root`); OpenTick does the scoping.
- Conditions on the theme's own options are kept: `html[data-opt-round="on"] .task { … }` switches a rule on and off.
- `@import`, `expression()`, `javascript:`, `-moz-binding` and `behavior` are removed. A `url()` may only be an embedded `data:image/…` or `data:font/…` address, or a `#fragment`; every other address becomes `none`, so nothing is ever loaded from the web. `image-set()`, `cross-fade()`, `src()`, `element()` and `paint()` are removed too.
- Escapes that spell a forbidden word in another way (`u\72l(`) are written out before the checks run, so they are caught.
- It must be under 100 KB.

### Fonts

A theme can change the font in two ways:

- Name a font every device has: `body { font-family: ui-monospace, Menlo, Consolas, monospace; }`. The [Terminal themes](../packs/terminal-themes.json) do this.
- Embed a font file as a `data:font/…` URL in an `@font-face` rule and use it. Keep fonts small: a theme's CSS is limited to 100 KB.

Whatever a theme does, people can still choose their own fonts in *Settings → Appearance → Fonts & text* (the interface, notes and code each get a typeface), and add their own CSS in *CSS snippets*: a `.css` file, pasted text, or a font file that OpenTick embeds as data. Snippets are cleaned in the same way as a theme's CSS and are switched on and off one by one.

## A theme as a `.css` file

A person can add a plain `.css` file as a theme instead of a pack (*Settings → Appearance → Custom themes*). It uses the same variables, and its comments carry the name, the base and the options:

```css
/* @name: Midnight ink */
/* @base: dark */
/* @option round: range 0 20 10 1 | Corner roundness */
/* @option compact: toggle off | Tighter rows */
:root { --bg: #12141c; --text: #e6e8f0; --acc: #7c9cff; }
.task { border-radius: calc(var(--opt-round) * 1px); }
```

The option lines are `range <min> <max> <default> <step>`, `toggle on|off`, `choice <a,b,c> <default>` and `color <#hex>`, then `| label`. A `.css` file is cleaned and scoped the same way as a pack's theme.

## More than colours (format 6)

> **Early stage.** These parts are new in OpenTick 0.11.0 and may change. Updates made at this stage **may introduce breaking changes**.

A theme can also change **typefaces, sounds, layout, the look of Glass, the colours of the words typed into a task, and the colours new drawings start with**. All of it sits next to `name`, `base`, `vars` and `css`, all of it is **data** that OpenTick checks against fixed lists and ranges (anything outside is left out with a warning), and none of it runs. A theme with any of these parts makes the pack **format 6**.

```json
{
  "name": "Quiet glass", "base": "glass",
  "font":   { "ui": "rounded", "text": "readable", "code": "mono", "lh": 110 },
  "sounds": { "done": [[660, 0, 0.12, "sine", 0.8], [880, 0.1, 0.22, "triangle", 0.7, 1]] },
  "layout": { "rows": "airy", "radius": 14, "sidebar": "left", "sidebarWidth": 280 },
  "glass":  { "blur": 34, "tint": 58, "sat": 190, "edge": 60, "shine": 26, "wall": ["#a8c8ff", "#ffc8e4", "#c8ffe0"] },
  "kw":     { "date": "#2a7de1", "time": "#0f8a7a", "prio": "#d9480f", "tag": "#7048e8" },
  "draw":   { "palette": ["#1b1b1b", "#2e5be0", "#c2410c"], "paper": "dots", "paperColor": "#fffdf5", "width": 3 }
}
```

The complete theme is [example-theme.json](examples/example-theme.json).

| Part | Keys | What and which values |
| --- | --- | --- |
| **`font`** | `ui`, `text`, `code`, `lh`, `faces` | `ui`, `text` and `code` are the typeface of the interface, of notes and of code. Use one OpenTick lists (`system`, `humanist`, `geometric`, `rounded`, `serif`, `slab`, `mono`, `readable`) **or the `name` of a font file you embed**. `lh` is the line spacing in percent, 85 to 150. `faces` embeds up to **2** font files, each `{ "name", "data", "weight", "style" }`, where `data` is `data:font/woff2;base64,…` (or `woff`, `ttf`, `otf`) of up to about 180 KB, `weight` is 100 to 900 and `style` is `normal` or `italic`. |
| **`sounds`** | one list of notes for each of `done`, `undo`, `tick`, `add`, `sched`, `trash`, `start`, `chime`, `streak`, `error` | A sound is written as **notes**, nothing is downloaded: each note is `[frequency, start, length, wave, gain, bell]` (or an object with `freq`, `at`, `len`, `wave`, `gain`, `bell`). Frequency 40 to 5,000 Hz; start 0 to 2 s; length 0.03 to 1.5 s (a sound ends within 2.5 s); `wave` is `sine`, `triangle`, `square` or `sawtooth`; gain 0.05 to 1; `bell` (`1`) adds a soft ringing tail. Up to 8 notes per sound. |
| **`layout`** | `rows`, `radius`, `sidebar`, `sidebarWidth`, `detailWidth` | `rows`: `tight`, `normal` or `airy`. `radius`: how round corners are, 0 to 24 px. `sidebar`: `left` or `right`. `sidebarWidth`: 200 to 420 px. `detailWidth`: the width of the task panel, 300 to 560 px. |
| **`glass`** | `blur`, `tint`, `sat`, `edge`, `shine`, `wall` | The numbers behind the [Glass theme](#the-glass-theme): `blur` 0 to 60, `tint` 20 to 96 (how milky the panes are), `sat` 100 to 260, `edge` 0 to 100 (how bright the edge catches the light), `shine` 0 to 60 (`false` for none). `wall`: two to four colours that are the soft colours behind the glass. They apply while the theme's `base` is `glass` or `glass-dark`. |
| **`kw`** | `date`, `time`, `dur`, `prio`, `tag`, `list`, `class`, `repeat`, `remind`, `contact`, `kind`, `custom` | The colour of each kind of **word that OpenTick recognises when a task is typed**, such as *tomorrow* or *1pm* in "Do it tomorrow 1pm !high", in quick add and in every place a task is made. `custom` is the colour of the person's own keywords. Each is `#rgb` or `#rrggbb`. |
| **`draw`** | `palette`, `paper`, `paperColor`, `width` | What a **new drawing** starts with: up to 16 colours, a paper (`plain`, `grid`, `dots`, `lines`), the colour of the paper and a line width of 1 to 24. See [Drawing](drawing.md). |

How these behave:

- They apply **while the theme is chosen**, and stop when another theme is. A pack still **never switches the theme the person uses**.
- **The person is in charge.** In *Settings → Appearance → This theme also changes*, each part (font, sounds, layout, glass look, keyword colours, drawing colours) has its own switch, and **whatever the person chose themself** (a typeface in *Fonts & text*, a panel they resized, the glass sliders) **wins over what a theme suggests**.
- A theme is kept with the person's other settings and **syncs** like them.
- Keep sounds **short and soft**: they play often. Sounds also follow the person's own sounds switch and volume.
- A font file is part of the 400 KB limit on the pack. Embed **one** face if you can, in woff2.

### The Glass theme

OpenTick 0.11.0 has a **Glass** theme (light) and a **Glass dark** theme: panes that blur, tint and catch the light like frosted glass, over soft colour. A pack theme can use either as its `base`, and can change the numbers above. They work best with a theme that leaves most colours to the base and sets only the accent. See what a theme really looks like in the library's [screenshots](screenshots.md): each theme of a pack is photographed on its own.

## Themes in a pack

At most 6 themes in a pack. A theme is added to *Settings → Appearance → Custom themes*, and **adding a pack never switches the theme the person uses**.
