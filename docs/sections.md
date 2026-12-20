# Sections

A section is a list of named fields and some optional starter entries. In the app it has its own page, views, search, sort, grouping, reminders and sync, exactly like the sections built into OpenTick.

```json
{
  "key": "books", "name": "Books", "icon": "book-open", "color": "#8e5cf7", "title": "Title",
  "view": "cards", "checkable": false,
  "sort": { "f": "rating", "dir": "desc" }, "group": "status",
  "fields": [], "entries": [], "ui": {}
}
```

| Key | Meaning |
| --- | --- |
| `key` | The section's stable identity across versions of the pack, and what a button's `arg.sec` refers to. Lower-case words and hyphens. If you leave it out it is made from the name. |
| `name` | The name in the sidebar (40 characters). Required. |
| `icon` | An icon name from OpenTick's icon set (`book-open`, `leaf`, `home`, `graduation`, `gift`, `map`, `utensils`, `briefcase` and more). An unknown name falls back to a default. An [icon pack](icons.md) can add icons. |
| `color` | `#rgb` or `#rrggbb`. |
| `title` | What the first line of each entry is called ("Title", "Recipe", "Place"). |
| `view` | `list`, `cards`, `table` or `board` (a board needs a [`ui.board`](look.md#board)). People can change it later. |
| `checkable` | `true` gives every entry a tick box, so the section works like a to-do list. |
| `sort` | `{ "f": <field key>, "dir": "asc" | "desc" }`. `f` can also be `"title"` or `"created"`. Entries with no value go last either way. |
| `group` | The key of a `select` or `check` field to group by, or `""`. |
| `ui` | The section's [look](look.md). |
| `groups`, `templates` | [Groups and templates](#groups-and-templates). |
| `actions`, `related`, `reminders` | [Actions, related entries and reminders](#actions-related-entries-and-reminders). |

## Fields

Each field is `{ "key", "name", "type", "opts" }` plus the optional properties below. `key` (letters, digits, `-` and `_`, 24 characters) is how entries and the rest of the pack refer to the field. OpenTick gives every field a fresh id when the pack is added, and remembers the key so updates can match it.

| `type` | Value in an entry | Notes |
| --- | --- | --- |
| `text` | a string (500 characters) | one line |
| `note` | a string (5,000 characters) | several lines, Markdown |
| `number` | a number | |
| `date` | `"YYYY-MM-DD"` | |
| `check` | `true` | a tick box; leave it out for unticked |
| `select` | one of `opts` | `opts` is the list of choices (30 at most, 40 characters each); `group`, `sort`, a board and a card's accent follow it |
| `multiselect` | `["a", "b"]` | several of `opts` |
| `rating` | `1` to `5` | shown as stars |
| `url` | `"https://…"` | only `http` and `https` links are ever made clickable |
| `tags` | `["a", "b"]` | lower-case words |
| `calculated` | *(none: it is worked out)* | read-only, from a `formula` |

### Properties every field can have

```json
{
  "key": "pages-read", "name": "Pages read", "type": "number",
  "description": "Where you are now", "placeholder": "e.g. 120", "default": 0, "required": false,
  "min": 0, "max": 5000, "integer": true,
  "format": { "unit": "pages", "decimals": 0, "thousands": true },
  "group": "progress",
  "visibleWhen": { "field": "status", "in": ["Reading", "Finished"] }
}
```

| Property | Applies to | Meaning |
| --- | --- | --- |
| `description` | every type | A line of help under the field (200 characters). |
| `placeholder` | text, note, url, number, date, select, tags, multiselect | The grey hint in an empty box (60). |
| `default` | every type but `calculated` | What a **new** entry starts with. A date may be `"today"`. It must fit the field's own rules, or it is left out. |
| `required` | every type but `check` and `calculated` | An entry cannot be saved while the field is shown and empty. |
| `min`, `max` | `number`: smallest and largest. `date`: a date or `"today"`. `multiselect`, `tags`: how many may be chosen. | A range nobody could meet is left out, with a warning. |
| `minLength`, `maxLength` | text, note, url | How long the text may be. |
| `integer` | number | Whole numbers only. |
| `format` | number, calculated, date | How the value is shown: `prefix`, `suffix`, `unit`, `decimals` (0 to 6), `style` (`number`, `integer`, `percent` shows 45 as 45%, `ratio` shows 0.45 as 45%, and for calculated fields `date`), `thousands`, `dateFormat` (`short`, `long`, `iso`), `progress` (`true` draws a bar) and `progressMax`. |
| `group` | every type | The `key` of one of the section's `groups`. |
| `visibleWhen` | every type | When the field is shown, see below. |

### `visibleWhen`

One condition is `{ "field": <key>, <test> }`, the test being one of `"equals": v`, `"notEquals": v`, `"in": [..]`, `"notIn": [..]` or `"filled": true | false`. `{ "all": [..] }` and `{ "any": [..] }` combine up to four conditions, one level deep. `equals: ""` means "has no value"; for a tick box `equals: true` means ticked.

A hidden field **keeps whatever was typed** but counts as empty for everything else: other conditions, formulas, required, the list, the search and the sort. A condition that leads back to itself is left out with a warning.

### Calculated fields

```json
{ "key": "percentage-done", "name": "Percentage done", "type": "calculated",
  "formula": "min(100, round(100 * [pages-read] / [total-pages], 1))",
  "format": { "style": "percent", "decimals": 1, "progress": true } }
```

A formula is read by a small parser inside OpenTick. It is **never run as code**: there is no `eval`, and nothing in it can reach anything but the numbers, dates, tick boxes and ratings of the same entry. It has numbers, `+ - * / % ^`, parentheses, comparisons (`< <= > >= = == != <>`, giving 1 or 0), the constants `pi`, `e`, `true` and `false`, and the functions `min`, `max`, `round(x, digits)`, `abs`, `floor`, `ceil`, `sqrt`, `pow`, `mod`, `sum`, `avg`, `clamp(x, lo, hi)`, `if(test, then, else)`, `and`, `or`, `not`, `n(x)` (a missing value as 0), `blank(x)` and `today()`. `[key]` names a field.

- An input that is **empty makes the result empty**, not 0, so a half-filled entry shows nothing instead of a wrong number. Use `n([x])` to count a missing value as 0.
- Dividing by zero, a missing field, a text or choice field, a formula that refers to itself, and a formula over 300 characters, 120 steps or 24 levels deep are **errors**: the field shows a warning and the entry can still be saved.
- A calculated field is **not stored**. It is worked out whenever it is shown, so it can never disagree with its inputs. Dates are whole days, so `today() - [started]` is a number of days.
- Pack actions and reminders read stored values: a reminder can follow a stored date field, not a calculated one.

## Groups and templates

```json
"groups": [ { "key": "progress", "name": "Reading progress", "description": "optional" } ],
"templates": [ { "key": "ebook", "name": "Ebook", "title": "New ebook",
                 "notes": "optional", "values": { "status": "Reading", "genres": ["Fiction"] } } ]
```

Fields without a group come first in the entry form, then each group in its own box. A template is a starting point for a new entry: its `values` (by field key) are written over the field defaults, and applying one to an entry being edited fills only what is empty. Up to 8 groups and 8 templates per section.

## Entries

```json
{ "key": "dune", "title": "Dune", "vals": { "author": "Frank Herbert", "status": "Finished", "rating": 5 }, "notes": "Read it twice.", "done": false }
```

`vals` is keyed by field `key`. Entries are optional, and a pack of empty sections is often best. When there are entries, keep them few and obviously made up or in the public domain, and never include real people's details. An entry's `key` lets an update add *new* starter entries without touching the ones people have. Links to people are never part of a pack.

## The sections a pack can reach (format 6)

Since format 5 a pack can read and change **every section of OpenTick** through [permissions](permissions.md), actions, related panels, reference fields and [panels](panels.md). Format 6 adds the sections that were still out of reach, so the sections that were still out of reach are now added. The earlier ones (tasks, notes, habits, projects, classes, lessons, lists and the rest) are in [Format 5](format-5.md); these are new:

| Target | What it is | Fields (read only unless marked) | A pack can |
| --- | --- | --- | --- |
| `focus` | The **Focus timer itself**: one record, "Focus timer" | `state`, `seconds-left`, `total-seconds`, `sessions-today`, `minutes-today` (read only); `mode`, `running`, `command`, `task`, `focus-minutes`, `short-minutes`, `long-minutes`; for a logged session `minutes`, `date` | read the clock, start and pause it (`running`), skip or reset it (`command`: `skip` or `reset`), change its lengths, point it at a task, **log a finished session** (`create_record`). Shown live by the [`focus.timer` embed](panels.md#focustimer-the-real-focus-timer). |
| `calendar` | Everything on the calendar, as records | `title`, `date`, `start`, `end`, `kind`, `source` | read, link |
| `stats` | The numbers of the Statistics page | `tasks-done`, `tasks-open`, `tasks-overdue`, `focus-minutes`, `focus-sessions`, `habit-check-ins` | read, link |
| `history` | The History page (what happened, and when) | `action`, `kind`, `date`, `time` | read, link |
| `boards` | Kanban boards | `title` (can be changed), `columns`, `cards`, `move-card` (can be set) | read, rename, **move a card** by setting `move-card` to `<task id> \| <column name>` (a card moved to a finished column is ticked off) |
| `daysoff` | Days off and cancelled lessons | `title`, `from`, `to`, `lesson`, `date`, `color` (all can be set); `kind` | read, make, change and delete |
| `drawings` | The drawings made in notes | see [Drawing](drawing.md#the-drawings-section) | read, make, change and delete; the picture and strokes need `view_record_details` |
| `files` | Files attached to tasks and notes | `title`, `type`, `size`, `added`, `attached-to` | read, link. **Never the contents of a file.** |
| `tags` | The tags the person uses | `title`, `color` (can be set); `uses` | read, make, rename, recolour and delete |
| `settings` | A short, safe list of **preferences** | `theme`, `time-format`, `week-start`, `date-style`, `spacing`, `reduce-effects`, `sound`, `volume` (all can be set); `title` | read and change **only these**. Never keys, passwords, sync, encryption or anything about an account. |

As everywhere, **a pack can do only what the person allowed**: each target has its own capabilities (listed in [Permissions](permissions.md#asking)) and the person decides one by one. Naming one of these targets makes a pack format 6.

## Keeping a section in step (format 6)

Some sections are really a **copy of another one**: a *Subjects* section with one entry for every class, a *Reading list* with one entry for every book in a library. A section can say so with `sync`, and OpenTick then keeps it up to date: **add a class and a subject appears; rename the class and the subject follows**.

```json
"sync": [
  { "id": "from-classes", "name": "Update from Classes", "from": "classes", "into": "class",
    "map": { "title": "{title}", "short-name": "{short}", "room": "{room}" }, "update": true, "auto": true }
]
```

| Key | Meaning |
| --- | --- |
| `id`, `name` | A stable id (24 characters) and the label of the button *Update from Classes* in the section. Up to **4** rules per section. |
| `from` | The section to read: `classes`, `tasks`, `habits`, … any section a pack can reach, or a slot (whatever section the person chose). |
| `into` | The `key` of a **reference field of this section** whose `ref.to` is `from`. Each entry points back at its record, so it is found again and never made twice. |
| `map` | What to fill: field key (or `title`) → text with `{field}` of the source record in it. Up to 12 fields. A `calculated` or `reference` field cannot be filled. `title` is `{title}` if you leave it out. |
| `update` | Refresh the mapped fields when the source changes (default `true`). `false` = only add. |
| `auto` | Run by itself whenever the source changes (default `true`). The button always works. |

A second kind of rule fills an entry from the record **its own reference field points at**: a *lookup*.

```json
{ "id": "subject-from-class", "via": "class", "map": { "subject": "{title}" } }
```

When an entry's `class` is chosen its `subject` is that class's name, and **follows a rename**. `via` is the key of a reference field; `from` is taken from it.

Rules you can rely on:

- **It reads through the pack's own permissions**: `list_records` and `view_record_summary` on the section it reads, for the fields in `map`. A pack not allowed to read Classes gets nothing and the button says why. A rule whose permissions the pack does not ask for is **left out with a warning**.
- **Nothing is ever deleted by it.** A class that is gone leaves its entry where it is. An entry the person deleted is **not made again by itself** (only the button brings it back).
- A `{field}` the source does not have is left out with a warning (OpenTick knows the fields of every section above).
- The [A-level revision planner](../packs/a-level-revision-planner.json) uses both kinds: its *Subjects* are kept in step with the person's Classes, and the *Topic tracker*, the *Revision timetable* and *Exams and deadlines* each take their subject from the class chosen.

## Actions, related entries and reminders

A pack is data, so a section can never *run* anything (the one exception is an opt-in [panel with code](panels.md#panels-with-code), which is not part of a section). A section can *declare* things that OpenTick then does for it, only as far as the person has allowed, and only when something they did triggers it. See [Permissions](permissions.md) for how access works. The [Reading tracker](../packs/reading-tracker.json) is a complete example.

### Actions (up to 8 per section)

An action is a button on an entry.

```json
{ "id": "reading-task", "name": "Add a reading task", "icon": "checklist", "op": "create_task", "link": true,
  "map": { "title": "Read {title}", "due": "{finish-by}", "notes": "{author}", "tags": "reading" } }
```

| `op` | Does | Permissions it needs |
| --- | --- | --- |
| `create_task` | adds a task (`map`: `title`, `due`, `notes`, `priority`, `tags`) | `tasks.create_record` (+ `tasks.link_records` with `"link": true`) |
| `create_note` | adds a note (`map`: `title`, `body`, `tags`) | `notes.create_record` (+ `notes.link_records` with `"link": true`) |
| `link_task`, `link_note` | links a task or note the person picks by title | `search_records`, `link_records`, `view_record_summary` on that target |
| `complete_linked` | marks the linked tasks done | `tasks.view_relationships`, `tasks.complete_record` |
| `reopen_linked` | opens them again | `tasks.view_relationships`, `tasks.reopen_record` |
| `create_record`, `edit_record`, `update_linked`, `delete_record` (format 5) | make, change or delete records in *any* section, with a confirmation and Undo for the last three | see [Format 5](format-5.md#3-actions-up-to-8-per-section) |

In `map`, `{title}` is the entry's title and `{field-key}` the value of one of the section's fields. An action whose permissions the pack does not list could never run, so it is left out with a warning.

### Related entries (one per target)

A panel on an entry that lists the records of a section linked to it (`tasks` and `notes`; from format 4 also `habits`, `projects`, `countdowns` and slots; from format 5 every section, and `"show": "all"` for a whole section, see [Format 5](format-5.md#4-related-panels)): `{ "target": "tasks", "fields": ["title", "status", "due-date"], "title": "Reading tasks" }`. It needs `view_relationships` and `view_record_summary` on that target.

### Reminders (up to 8 per section)

```json
{ "id": "finish-by", "name": "Finish by", "kind": "date", "field": "finish-by", "before": [1440, 0], "time": "09:00",
  "title": "Finish {title}", "skipWhen": { "field": "status", "equals": "Paused" } },
{ "id": "read-a-little", "name": "Read a little", "kind": "repeat", "every": { "n": 1, "unit": "day" }, "time": "20:00",
  "from": "started", "until": "finished", "on": false }
```

| Key | Meaning |
| --- | --- |
| `id`, `name` | Lower-case id (30 characters, unique in the section) and the name the person sees. |
| `kind` | `date`: at a date field of the entry. `repeat`: every `every.n` `day`, `week` or `month` (n up to 365), optionally only on `days` (0 Sunday to 6 Saturday). |
| `field` | For `date`: the date field. If it is empty or hidden there is no reminder. |
| `before` | For `date`: minutes before the date's `time` (up to five values, each 0 to 43,200). `[1440, 0]` is a day before and on the day. |
| `time` | `HH:MM`, the person's local time. |
| `from`, `until` | For `repeat`: date fields that bound it. |
| `scope` | `entry` (default) or, for `repeat`, `section`: one reminder for the whole section. |
| `title`, `body` | Text with `{title}` and `{field-key}`. |
| `on` | Whether it starts switched on (default `true`). The person can switch each one on or off and set its time. |
| `skipDone`, `skipWhen` | Skip ticked-off entries (default `true`) or entries whose field equals a value. |

Reminders need `reminders.create_reminder`. They appear in OpenTick's own reminder list and can be snoozed or dismissed like any other.
