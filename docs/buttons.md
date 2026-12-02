# Quick buttons

Quick buttons are round buttons that float over every page and do one thing with one tap. People set up their own in *Settings → Quick buttons*; a pack can add up to six more.

```json
"buttons": [
  { "key": "idea", "name": "New idea", "icon": "lightbulb", "color": "#c98a00",
    "act": "entry", "arg": { "sec": "ideas" }, "mode": "free", "anchor": "br", "ox": 18, "oy": 154, "size": "md" },
  { "key": "today", "name": "Do today", "icon": "sun",
    "act": "task", "arg": { "due": "today", "priority": 2, "tags": ["today"] }, "mode": "sticky", "anchor": "br", "ox": 18, "oy": 86 }
]
```

| Key | Meaning |
| --- | --- |
| `key` | The button's id within the pack (24 characters: lower-case letters, digits and hyphens). Keep it stable. |
| `name` | The label (40 characters), shown on hover and read aloud by screen readers. |
| `icon` | One of OpenTick's icon names, or a single emoji. An [icon pack](icons.md) can add icons. |
| `color` | `#rrggbb`, or leave it out to use the theme's accent. |
| `act` | What it does: see below. |
| `arg` | The details of the action. |
| `mode` | `sticky`: stays at a corner of the screen at the distance set. `free`: the person can drag it anywhere, any time, and OpenTick remembers where on that device. |
| `anchor` | The corner or edge a sticky button sits at: `br`, `bl`, `tr`, `tl` (corners), `bc`, `tc` (bottom and top centre). |
| `ox`, `oy` | The distance in pixels from that anchor (0 to 600). |
| `size` | `sm`, `md` or `lg`. |

## What a button can do

| `act` | Does | `arg` |
| --- | --- | --- |
| `task` | Opens the quick-add task box with things already filled in. | `list`, `due` (`today` or `tomorrow`), `priority` (1 to 3), `tags` (up to five) |
| `note` | Starts a new note. | |
| `entry` | Starts a new entry in one of **this pack's own sections**. | `sec`: the section's `key` |
| `timer` | Starts or pauses the focus timer. | |
| `go` | Opens a section. | `sec`: the section's `key`, or the name of a built-in section |

Pressing a button never saves anything by itself: the add-task box and the entry form open, and the person decides. A pack **cannot** make a button that runs a command by name; only the person can set that up for themselves.

## What the person gets

- One permission, `buttons.add_buttons`, added to the install screen for you. Nothing is drawn until it is allowed, and taking it back removes the buttons.
- Every button is also an action in *Settings → Keyboard* ("Quick button: …"), so each can have its own key.
- They can hide or move any button a pack added, switch all quick buttons off, and turn individual ones off.
- A free button is kept inside the window while it is dragged, and Alt with the arrow keys moves a focused one, so a button can always be reached with a keyboard as well.

## Tips

- Two or three buttons make a good set; six is the limit for a reason.
- Give sticky buttons different corners or distances so they do not sit on top of each other.
- A `go` button next to an `entry` button works well for a section of your own: one adds, the other opens.

See [`quick-capture`](../packs/quick-capture.json) for a pack with five buttons and an Ideas section of its own.
