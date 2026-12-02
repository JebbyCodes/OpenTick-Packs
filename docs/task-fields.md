# Task fields

A pack can add its own fields to **every task** or **every note**, and keep what the person types in them. An estimate, an energy level, a "waiting for" note, meeting details: anything a section's fields can hold. The fields appear in a box on the task or note, and up to two of them can sit on the task's line in a list.

```json
"extends": [
  { "target": "tasks", "key": "planning", "name": "Planning", "row": ["estimate", "energy"],
    "fields": [
      { "key": "estimate", "name": "Estimate", "type": "number", "min": 0, "max": 1440, "integer": true, "format": { "unit": "min" } },
      { "key": "hours", "name": "In hours", "type": "calculated", "formula": "round([estimate] / 60, 1)", "format": { "unit": "h", "decimals": 1 } },
      { "key": "energy", "name": "Energy it needs", "type": "select", "opts": ["Low", "Medium", "High"], "default": "Medium" },
      { "key": "waiting", "name": "Waiting on someone", "type": "check" },
      { "key": "waiting-for", "name": "Waiting for", "type": "text", "visibleWhen": { "field": "waiting", "equals": true } }
    ] }
]
```

| Key | Meaning |
| --- | --- |
| `target` | `tasks` or `notes`. |
| `key` | The set's stable identity, so an update finds it again (24 characters: lower-case letters, digits and hyphens). |
| `name` | The name of the box (40 characters). |
| `fields` | The same fields a [section](sections.md#fields) has, with every rule that applies there: types, defaults, ranges, formats, `visibleWhen`, calculated fields. |
| `groups` | Optional [groups](sections.md#groups-and-templates) inside the box. |
| `row` | Up to two field keys to show on the task's line in a list. Long text (`note`) fields cannot go there. |

A pack can have up to four sets of fields.

## How it works for the person

- The pack asks for **one** permission, `extend_fields`, on tasks or on notes. OpenTick adds the request to the install screen whether or not the pack wrote it, so you do not have to. Nothing is drawn until it is allowed.
- Values live on each task or note, so they **sync, merge and are encrypted** with it like any other part of it.
- The pack's fields can read and change **only their own values**. They cannot read the rest of a task or note.
- Taking the permission back, switching the pack off or removing it stops the fields being drawn, but **what was typed stays** on the task and comes back if the pack does. *Remove and delete its data* clears it.
- Updating the pack keeps every value; a field the new version no longer has is simply not shown.

## Tips

- Keep to a handful of fields. Every task shows the box.
- Use `visibleWhen` so rarely needed fields stay out of the way (as "Waiting for" does above).
- Use a calculated field to turn what people type into something useful, as "In hours" does. It is never stored, so it cannot disagree with its inputs.
- Fields that are tied to a single section belong in that [section](sections.md) instead.

See [`planning-fields`](../packs/planning-fields.json) for a working pack with a box on tasks and a box on notes.
