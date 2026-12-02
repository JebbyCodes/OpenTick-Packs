# Look

A section can carry its own look. You say **what** you want in a few lines of data, and OpenTick does **all** of the drawing, in the colours of the theme the person has chosen. A pack gets a face of its own without being able to hide the app's controls, break the layout or load anything.

```json
"ui": {
  "look":    { "accent": "#2f9e8f", "radius": "lg", "density": "cozy", "surface": "soft", "font": "rounded" },
  "header":  { "tagline": "What is moving, what is waiting, what is done.", "banner": "gradient" },
  "summary": [ { "label": "Doing", "calc": "count", "where": { "field": "status", "equals": "Doing" } } ],
  "card":    { "title": "{title}", "subtitle": "{area}", "badge": "priority", "meter": "progress", "meta": ["due"],
               "accent": { "field": "status", "colors": { "Doing": "#2f9e8f", "Done": "#6aa84f" } }, "footer": "Hours so far: {hours}" },
  "board":   { "field": "status" },
  "views":   ["board", "cards", "list", "table"],
  "empty":   "No projects yet. Add the first one."
}
```

Inside `ui`, fields are named by their **`key`**. Anything that is not a field of the section, or is the wrong kind of field, is left out with a warning that says which.

## `look`

| Key | Choices |
| --- | --- |
| `accent` | A `#hex` colour. It is **mixed into** the theme's own colours, never drawn as text on its own, so contrast stays right in every theme. |
| `radius` | `none`, `sm`, `md`, `lg`, `pill`: how round the corners are. |
| `density` | `compact`, `cozy`, `roomy`: how much space entries get. |
| `surface` | `flat`, `soft`, `outline`, `glass`: how cards and boxes are drawn. |
| `font` | `ui`, `serif`, `mono`, `rounded`: a font family chosen from the ones every device has. |
| `size` | `sm`, `md`, `lg`: the text size inside the section. |

## `header`

`tagline` is one line under the section's name (140 characters). `banner` is `tint`, `gradient` or `stripe`, drawn in the accent.

## `summary`

Up to six tiles above the entries. Each is `{ "label", "calc", "field", "where" }`.

| `calc` | Needs | Shows |
| --- | --- | --- |
| `count` | nothing (optionally `where`) | how many entries, or how many match `where` |
| `percent` | `where` | the share of entries that match `where` |
| `sum`, `avg`, `min`, `max` | `field`: a `number`, `calculated` or `rating` field | the total, average, smallest or largest value, in the field's own format |

`where` is `{ "field", "equals": "text" }`, `{ "field", "filled": true }` or `{ "field", "notFilled": true }`. A tile with no value yet (an average of nothing) shows nothing rather than 0.

## `card`

How an entry looks in Cards and on the Board. It is a small template of field keys, never HTML.

| Key | Meaning |
| --- | --- |
| `title` | A template: `"{title}"` or text with field keys in braces (`"{title} · {author}"`). |
| `subtitle`, `footer` | The same, one line each. |
| `badge` | A field shown as a small chip (usually a `select`). |
| `meter` | A `number` or `calculated` field drawn as a bar. Use the field's `format.progressMax` to say when the bar is full. |
| `stars` | A `rating` field drawn as stars. |
| `meta` | Up to four fields shown as small facts. |
| `accent` | `{ "field": <select field>, "colors": { "<choice>": "#hex" } }`: the card's stripe takes the colour of its choice. |

## `board`

`{ "field": <select field> }` turns the section into a Board: one column per choice of that field. A card moves to another column with its arrows or by dragging, which changes the field. List the view as `"board"` in `views`, and set the section's own `view` to `"board"` if it should open there.

## `views` and `empty`

`views` lists which of `list`, `cards`, `table` and `board` are offered (`board` only with a `board`). `empty` is the sentence shown while the section has no entries (160 characters).

## Good looks

- Pick one accent and let the theme do the rest.
- Use `accent.colors` for the one field people scan by (a status, a meal, an area), not for several.
- Test with a light and a dark theme, and with the High contrast themes.
- A summary of three or four tiles reads at a glance; six is a lot.
