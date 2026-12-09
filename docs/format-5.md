# Format 5: read and write every section

Format 5 (OpenTick 0.10.2) lets a pack **read and write every section of the app**, the built-in ones and the ones people add, as far as the person allows, one permission at a time. Everything stays data: a pack never runs anything, and nothing it declares happens unless the person presses its button (or switches it on) and has allowed it.

Use format 5 only if you use something on this page. If you do not, keep the lower number: the library refuses a pack whose `format` is lower than what it uses, and an older OpenTick, given a format 5 pack, opens it with a warning and **only the parts it understands** (an action or panel it does not know is left out). **Everything published before keeps its format and keeps working**: format 5 adds, it never changes what a lower format means.

One complete example, tested against a real OpenTick on every change, is in [`docs/examples/`](examples/): [example-classes.json](examples/example-classes.json). The [A-level revision planner](../packs/a-level-revision-planner.json) (1.1.0) uses format 5 for its optional Classes link.

## 1. The sections a pack can reach

| Target | What it is | Notes |
| --- | --- | --- |
| `tasks`, `notes` | Tasks and Notes | as before; tasks also have the fields `kind` (`exam` or `homework`) and `class` |
| `habits`, `projects`, `countdowns` | Habits, Projects, Countdowns | read **and write** now (before: finding, summarising and linking only) |
| `contacts` | Contacts | the **title** by default; every other contact field is a *personal detail* (see below) |
| `classes` | The classes of the Classes timetable | `title`, `short`, `room`, `color`; the teacher is shown, not written |
| `lessons` | The lessons of the timetable | `class`, `day`, `period`, `room`, `week` |
| `periods` | Lesson times | `title`, `start`, `end`, `break` |
| `timezones` | Time zones | `title`, `zone` |
| `templates` | Note templates | `title`, `tags`, `body` |
| `lists` | Task lists | `title`, `color`. **A list can be created and renamed, never deleted** by a pack. |
| `slots` | Weekly slots | `title`, `days`, `start`, `end`, `location`, `color`, `notes` |
| `slot:<name>` | A section the person chose for one of the pack's [slots](format-4.md) | as in format 4 |
| `pack:<id>` | Another installed pack's sections | as in format 4 |

What is **not** offered: days off, saved boards, statistics, history and settings. A teacher is not a target of its own (teachers are contacts, or read-only text on a class or lesson).

## 2. The capabilities

Each section lists exactly the capabilities OpenTick implements for it; asking for one that does not exist on that section is left out with a warning, never silently turned into something else. The set is in [Permissions](permissions.md). The new ones:

| Capability | Meaning |
| --- | --- |
| `create_record` | Make new records. It cannot read or change the ones that exist. |
| `update_specific_fields` | Change **named fields** of records, never a field that is not in its `fields` scope. |
| `delete_records` | Delete records. (`delete_own_records` is still there and still means only the pack's own.) |
| `complete_record`, `reopen_record` | Tick off / reopen a task or a habit's day. |

### The scope `all`

`records` can now be `"pack-created"` (records this pack made), `"pack-linked"` (records its own entries are linked to) or **`"all"`** (any record of that section). `all` is the widest scope there is, so:

- it only counts when the pack **asks** for it *and* the person **allows** it; a pack never gets it by default;
- on the install screen a permission that is wide (`all`, or one that reads a contact's personal details) is **never ticked for the person**, is marked *Wide: any of your records* or *Personal details*, and allowing it later in *Settings → Sections & packs → Permissions* asks to confirm;
- narrowing a permission applies at once; widening it asks again.

When a pack is refused a record because its scope is narrower, OpenTick says so in plain words and where to change it. Ask for the narrowest scope that works: a pack that only edits what it created should say `pack-created`.

### Contacts and personal details

`contacts` reads and writes only the **title** (the name) unless the pack lists other fields in the scope. Those other fields (`organisation`, `role`, `email`, `phone`, `birthday`, `address`, `website`, `tags`, `notes`) are **personal details**: they are labelled that way on the install screen, never pre-ticked, and every read and write of them is a separate permission. A change to `email` or `phone` only touches the contact's first entry.

## 3. Actions (up to 8 per section)

Four new `op`s. As with every action, each runs **only when the person presses its button**; the ones that change or delete something that already exists show what will happen and **ask first**, and afterwards offer **Undo**.

| `op` | Does | Permissions it needs |
| --- | --- | --- |
| `create_record` | makes a record in `target`, filled from the entry (`map`) | `create_record` (+ `link_records` with `"link": true`) |
| `edit_record` | the person picks a record of `target` by its title; the pack changes the fields in `map` | `search_records`, `view_record_summary`, `update_specific_fields` |
| `update_linked` | changes the fields in `map` on the records of `target` that are linked to the entry | `view_relationships`, `update_specific_fields` |
| `delete_record` | the person picks a record of `target`; it is deleted after they confirm | `search_records`, `view_record_summary`, `delete_records` |

`complete_linked` and `reopen_linked` can now take a `target` as well (`"target": "habits"`); without one they mean tasks, as before.

```json
{ "id": "to-classes", "name": "Add to Classes as homework", "icon": "checklist", "op": "create_record", "target": "tasks", "link": true,
  "map": { "title": "{title}", "due": "{due}", "notes": "{what}", "kind": "homework", "class": "{class.ref}" } }
```

- `map` keys are the **field names of the target** (see the table above), not the pack's own. A key the target cannot write is left out with a warning.
- `{field-key}` is the entry's value as text. **`{field-key.ref}`** is the raw link of a *reference* field, to fill a field that points at a record (a task's `class`, a lesson's `class`).
- A value that does not fit (a date that is not a date, a class that does not exist) makes the whole action **refuse and change nothing**: an update is never half done.
- A new lesson never replaces a lesson in the same place: a clash is refused. Deleting a class asks first and, as when you delete one yourself, takes its lessons with it while tasks stay (no longer linked to it); deleting a lesson time removes its lessons. Undo puts back what a button deleted.
- Undo puts back only what is still exactly as the action left it. If you or a sync changed a record since, Undo leaves it alone: it can never overwrite newer work. Undo lasts as long as the message that offers it and is never stored.

## 4. Related panels

A panel can show a **whole section**, not only what is linked to the entry:

```json
{ "target": "lessons", "show": "all", "limit": 8, "fields": ["title", "day", "start", "end", "room"], "title": "Your timetable" }
```

`show: "all"` needs `list_records` and `view_record_summary` on the target (a linked panel, the default, still needs `view_relationships`). `limit` is 1 to 20 (default 10). Only the fields the person allowed are shown; with no permission the panel says so and links to the permission.

## 5. Reference fields

A `reference` field can now point at any of the sections above: `"ref": { "to": "classes" }`. As in format 4 it needs **no permission**: the pack never reads the class, OpenTick only shows its title to the person. A reference to `classes`, `lessons`, `periods`, `timezones`, `templates`, `lists` or `slots` needs format 5; one to `tasks`, `notes`, `habits`, `projects`, `contacts` or `countdowns` stays format 4.

## 6. What decides the format

OpenTick works the format out from what a pack uses, and the library refuses a lower number. A pack is format 5 as soon as it has any of:

- an action `create_record`, `edit_record`, `update_linked` or `delete_record`;
- `complete_linked` / `reopen_linked` with a target other than `tasks`;
- a related panel with `show: "all"`, or on `classes`, `lessons`, `periods`, `timezones`, `templates`, `lists`, `slots` or `contacts`;
- a reference field to `classes`, `lessons`, `periods`, `timezones`, `templates`, `lists` or `slots`;
- a permission on one of those sections, `delete_records`, the scope `"all"`, the task fields `kind` or `class`, or write capabilities on `habits`, `projects` or `countdowns`.

## 7. Updating a format 5 pack

As in [Updates](updates.md): keep every key. A **new permission, or a wider scope, in an update is asked for separately** and is never applied by "update without asking", and the library's pull request check tells the reviewer about it. An update never adds a permission the person did not see.

## 8. Limits, honestly

- A pack is **never** able to read or change anything while the vault is locked: every call is refused until it is unlocked.
- Every call, allowed or refused, is written to the pack's **Activity** list (permission and result, never the contents).
- Changing records on one device syncs like any other change. A deletion becomes a tombstone; a record edited on another device *after* the deletion comes back, as with the person's own edits.
- A pack that asks for write permissions is a pack to read before adding. The library's checks confirm the file says what it does; **a person reads the permissions of every pull request that adds one.**
- An older OpenTick (before 0.10.2) shows a warning for a format 5 pack and leaves out what it does not know: the new actions, panels, permissions and references do nothing there. `requires.app` says which version the pack was made for.
