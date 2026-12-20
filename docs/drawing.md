# Drawing

> **Early stage.** Drawing is new in OpenTick 0.11.0 (format 6). Updates made at this stage **may introduce breaking changes**: the kit and the stroke format below can still change.

OpenTick 0.11.0 has a **drawing editor** in notes (pen, marker, highlighter, shapes, text, an eraser that works with a smart pen's eraser end, and a page with a paper). A pack can use drawing in three ways:

| A pack can… | By |
| --- | --- |
| add **colours, papers and stencils** to the editor | the [`draw` kit](#the-draw-kit) |
| **read and write the person's drawings** (and make new ones) | the [`drawings` section](#the-drawings-section) and its permissions |
| **show** a drawing or a stencil on a page | a [`drawing` embed](panels.md#drawing-a-drawing-or-a-stencil) |
| choose the **colours and paper new drawings start with** | the `draw` part of a [theme](themes.md#more-than-colours-format-6) |

A complete, tested example of all of this is [example-drawing.json](examples/example-drawing.json).

## The `draw` kit

A pack may have a top-level `draw`:

```json
"draw": {
  "palettes": [ { "id": "sunset", "name": "Sunset", "colors": ["#2b2d42", "#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#ffffff"] } ],
  "papers":   [ { "id": "cream-grid", "name": "Cream grid", "bg": "grid", "paper": "#fff8e1" } ],
  "stencils": [ { "id": "mind-map", "name": "Mind map", "w": 400, "h": 260, "bg": "plain",
                  "strokes": [ { "k": "ellipse", "c": "#118ab2", "w": 3, "p": [150, 95, 250, 165] } ] } ]
}
```

While the pack is on, its palettes appear as colour swatches in the drawing editor, its papers in the page menu and its stencils behind a **Stencils** button. When the pack is switched off or removed they go with it. The kit is **plain data that OpenTick checks**, so it asks for **no permission**.

| Part | Keys | Limits |
| --- | --- | --- |
| `palettes` | `id`, `name` (60 characters), `colors`: a list of `#rgb` or `#rrggbb` colours | up to **12** palettes; each needs **at least 4** colours, and at most 24 are kept |
| `papers` | `id`, `name`, `bg`: `plain`, `grid`, `lines` or `dots`; `paper`: a colour, or `""` for a see-through page | up to **12** |
| `stencils` | `id`, `name`, `w`, `h` (16 to 4,000), `bg`, `strokes` | up to **40**; each with up to **400 strokes** and 60,000 numbers |

`id` is letters, digits, hyphens and underscores (40 characters); one is made up if it is missing. A palette with fewer than four colours, or a stencil with no usable strokes, is left out with a warning.

### Strokes

A **stencil** is a list of the same strokes a drawing is made of. Each stroke is an object:

| Key | Meaning |
| --- | --- |
| `k` | The kind: `pen`, `marker`, `hi` (highlighter), `line`, `arrow`, `rect`, `rrect` (rounded rectangle), `ellipse`, `tri` (triangle), `star`, `poly` (polygon or polyline) or `text`. Required. |
| `p` | The points, as `[x1, y1, x2, y2, …]` on the page. A **shape** (`rect`, `rrect`, `ellipse`, `tri`, `star`, `line`, `arrow`) uses **two** points: two opposite corners, `[x1, y1, x2, y2]`. A free stroke (`pen`, `marker`, `hi`) and a `poly` use as many as they need. `text` uses one. Required. |
| `c` | The colour (`#rrggbb`). Black if missing. |
| `w` | The line width, 0.25 to 200. |
| `o` | Opacity, 0.02 to 1. (A highlighter is 0.35 unless you say.) |
| `f` | A fill colour for a closed shape (not a `line` or an `arrow`). |
| `q` | Pen pressure for each point of a free stroke, 0 to 1. Optional. |
| `r` | The corner radius of a `rrect`. |
| `z` | `0` makes a `poly` an open line instead of a closed shape. |
| `t`, `s` | For `text`: the words (up to 2,000 characters) and the size (6 to 400). |

Numbers are kept to one decimal and clamped to a sensible range, and a stroke with an unknown `k`, no points or a text with no words is dropped. A stencil is placed in the **middle of the drawing being edited**, scaled to at most half the page and **selected**, so the person can move or resize it at once; it is one step they can undo, and it never touches anything else.

## The `drawings` section

`drawings` is a [section a pack can reach](sections.md#the-sections-a-pack-can-reach-format-6): the drawings the person made in notes. Fields:

| Field | Type | Writable | What |
| --- | --- | --- | --- |
| `title` | text | yes | the drawing's name |
| `width`, `height` | number | yes | the page, 16 to 8,000 |
| `paper` | colour | yes | the paper colour (`""` for none) |
| `background` | choice | yes | `plain`, `grid`, `lines` or `dots` |
| `strokes` | number | no | how many strokes it has |
| `updated` | date | no | when it last changed |
| `shown-in` | reference | no | the note that shows it |
| `markdown` | text | no | the line that shows it in a note: `![name](ot-drawing:<id>)` |
| `svg` | text | yes, **read in full** | the picture as an SVG file |
| `strokes-json` | text | yes, **read in full** | the strokes as JSON, the format above (up to 400 strokes from a pack) |

What a pack may do is the usual list of [permissions](permissions.md): `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `background`, `markdown`), `view_record_summary`, **`view_record_details`** (the SVG and the strokes: "read in full"), `create_record`, `update_specific_fields`, `delete_own_records` and `delete_records`, plus the linking ones.

- A pack **makes** a drawing from `strokes-json` **or** from an `svg`. An SVG that OpenTick itself exported carries its strokes inside it, so it comes back as a drawing the person can keep editing; **any other SVG becomes a picture to draw over** (it is kept as a locked picture, with strokes added on top). A drawing a pack makes is marked as the pack's, so it is **not** offered to the person for "unused drawings" clean-up.
- To put a drawing **in a note**, a pack writes the `markdown` line into the note's body.
- Reading the **picture** or the **strokes** needs `view_record_details`, the one permission that lets a pack see what the person drew, so ask for it only if you need it and explain why.
- Deleting a drawing asks the person first and can be undone, as for every other section.

### Drawings travel as Markdown

A drawing in a note is one line of Markdown, `![name](ot-drawing:<id>)`. Inside OpenTick that line shows the picture, and a click opens the editor. **Leaving OpenTick it becomes an ordinary SVG picture**, the way every Markdown app understands: a folder of `.svg` files next to the `.md` (in a `.zip`), or one `.md` with the pictures inside it as `data:` images. The SVG carries the strokes inside it (in a `<metadata>` block), so importing it again gives back a drawing that can still be edited. A pack that reads `markdown` or `svg` sees the same things that leave the app.

## Showing a drawing on a page

A [panel](panels.md) can show a drawing without any code:

```json
{ "id": "map", "name": "Mind map", "place": { "section": "sketches", "at": "top" }, "embed": { "type": "drawing", "stencil": "mind-map", "height": 220 } }
```

`"stencil"` names a stencil of **this pack's own kit** and needs no permission; `"id"` names one of **the person's drawings** and needs `drawings.view_record_details`.

## Starting colours from a theme

A theme can say which colours and paper **new** drawings start with, without any kit (see [Themes](themes.md#more-than-colours-format-6)):

```json
"draw": { "palette": ["#1b1b1b", "#2e5be0", "#c2410c"], "paper": "dots", "paperColor": "#fffdf5", "width": 3 }
```

What the person chose themself in the editor always wins over what a theme suggests.

## Advice for authors

- A kit costs nothing to ask for, so **give people a palette** that goes with your pack, and keep a stencil simple: a few shapes and a title, not a finished picture.
- Draw stencils on a page of a round size (400 by 260, 800 by 600) so they sit well in a new drawing.
- Use `strokes-json` rather than an SVG when you make drawings from a pack: the person can then keep editing them.
- Do not ask for `view_record_details` of drawings unless you really show or analyse what the person drew.
