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

`base` is `dark` or `light`: the built-in theme that supplies every variable you leave out. `vars` may use only these variables, and a theme must set at least `--bg`, `--text` and `--acc`:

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

## Themes in a pack

At most 6 themes in a pack. A theme is added to *Settings → Appearance → Custom themes*, and **adding a pack never switches the theme the person uses**.
