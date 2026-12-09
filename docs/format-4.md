# Format 4: references, slots and links to any section

Format 4 (OpenTick 0.10.1) lets a pack's entries **point at other records**: at other entries of the same pack, at records in the built-in sections, or at a section the **person** chooses. Everything stays data: a pack never runs anything, and a pack never gets to decide where it reaches. (Reading and writing the other sections of the app came later, in [format 5](format-5.md).)

Use format 4 only if you use something on this page. If you do not, keep the lower number: the library refuses a pack whose `format` is lower than what it uses, and an older OpenTick opens a newer pack with a warning and only the parts it understands.

Two complete examples, tested against a real OpenTick on every change, are in [`docs/examples/`](examples/): [example-references.json](examples/example-references.json) and [example-slots.json](examples/example-slots.json).

## 1. Reference fields

A field of type `reference` holds a link to a record. It shows as the record's title; the person picks the record from a list. A reference field needs **no permission**: the pack never reads the records it points at, OpenTick only shows their titles to the person.

```json
{ "key": "director", "name": "Director", "type": "reference", "ref": { "to": "section:people" } },
{ "key": "cast",     "name": "Cast",     "type": "reference", "ref": { "to": "section:people", "multi": true } }
```

`ref.to` says **where the field points**. Exactly one of:

| `to` | Points at | Notes |
| --- | --- | --- |
| `self` | an entry of the same section | for "parent", "related", "next in the series" |
| `section:<key>` | an entry of another section **of this pack** | the key is the section's key (its name as a slug: “People” is `people`) |
| `slot:<name>` | a section the person chooses | declare the slot in `permissions.slots` (below) |
| `tasks`, `notes`, `habits`, `projects`, `contacts`, `countdowns` | a record of that built-in section | needs the matching permission to *look records up* (below) |

`ref.multi: true` lets the field hold several links (up to 30). Without it, one.

### Writing references in starter entries

In the file, an entry names another entry of the pack with an **`@`**:

- `"@ada"`: the entry with `"key": "ada"` in the **same** section;
- `"@people/ada"`: the entry with `"key": "ada"` in the section whose key is `people`.

```json
{ "key": "first-light", "title": "First Light", "vals": { "director": "@people/ada", "cast": ["@people/ben", "@people/cleo"] } }
```

When the pack is added, OpenTick turns every `@…` into a real link to the entry it made, so a reference **never ends up as plain text**. A reference that points at nothing (a misspelt key) is left out, and the person is told. A reference to a record in a built-in section or a slot cannot be written in the file: the pack cannot know which records the person has. Those are filled in by the person.

Give the entries you point at a `key`. Without one they cannot be named in a file, and an update cannot tell them from the person's own entries.

**What OpenTick checks.** A reference field that does not say where it points, or points at a section the pack does not have, or at a slot the pack does not declare, is **turned into a text field**, with the values it had left out, and the file is read with a warning (which the library's check turns into an error, so it never gets published by accident).

## 2. Slots: "a section the person chooses"

A pack cannot know which section the person keeps their books in. A **slot** is a named place the pack asks about: *"Where do you keep your films?"* The person picks one of their sections (or says none). Until they choose, the slot means nothing and nothing reaches anywhere.

```json
"permissions": {
  "slots": [
    { "id": "films", "name": "Where you keep your films", "reason": "So a review can point at a film. You choose the section; the pack never picks one.", "accepts": "any", "required": false }
  ],
  "sections": [ … ]
}
```

| Part | Meaning |
| --- | --- |
| `id` | lower-case letters, digits and hyphens, up to 24. Used as `slot:<id>` everywhere else in the pack. |
| `name` | the question or label the person sees (up to 40 characters) |
| `reason` | why the pack asks (up to 160). Say it in words the person will understand. |
| `accepts` | `"any"` (any section: built-in or the person's own) or `"custom"` (only sections the person made or got from a pack) |
| `required` | `true` only if the pack truly cannot work without it. The person can still say none. |

A pack may declare **up to 4 slots**. Everything the person decided about a slot is stored with the rest of their data: it is synced, sealed with the passphrase when encryption is on, and taken back with one tap in *Settings → Sections & packs → the pack → Permissions*.

### Using a slot

- as the target of a reference field: `"ref": { "to": "slot:films" }`;
- as the target of an **action** with `"op": "link_record"`: `{ "id": "pick-film", "name": "Link a film", "op": "link_record", "target": "slot:films" }`. It opens a picker over the chosen section and links the pick to the entry;
- as the target of a **related panel**: `{ "target": "slot:films", "fields": ["title"], "title": "Films" }`, which lists the records of the chosen section that are linked to the entry (only the fields the person allowed).

`link_record` and a related panel also work with the built-in sections `habits`, `projects` and `countdowns` as the target (since 0.10.1), as well as `tasks` and `notes` (as before). **`contacts` was not one of them in format 4**: a pack could not search, list or link contacts, and an action or panel aimed at `contacts` was left out. From OpenTick 0.10.2 (format 5) it can, with the title only by default and everything else a *personal detail* the person must allow: see [Format 5](format-5.md). A *reference field* could always point at `contacts`: the person picks the contact, and only the contact's name is offered.

### Permissions for slots and the new built-ins

A slot is a **target** like any other, with the same one-capability-at-a-time rules ([Permissions](permissions.md)): the target id is `slot:<name>`, and the capabilities are the ones that fit a section that could be anything:

| Capability | Can narrow to |
| --- | --- |
| `discover_section`, `discover_fields`, `view_relationships`, `link_records`, `unlink_own_records` | (`link_records` never reads anything on its own) |
| `list_records`, `view_record_details` | |
| `search_records` | `title` |
| `view_record_summary` | `title`, `done` |
| `update_specific_fields` | `title`, `done`, `notes` |
| `create_record`, `delete_own_records`, `complete_record`, `reopen_record` | |

The person's permission is for **the section they chose**.

`link_record` needs `search_records`, `link_records` and `view_record_summary` on its target; a related panel needs `view_relationships` and `view_record_summary`. The library's check refuses a pack whose actions or panels need a permission it does not list.

Narrow every permission to the fields it needs, as for the other targets. The built-in targets `habits`, `projects` and `countdowns` take the same capabilities for finding, summarising and linking (`habits` also has `read_statistics`; a `countdowns` summary may show `title` and `date`; `habits` and `projects` show only the title).

## 3. What the person sees

Before anything is added, the install screen lists the slots as questions ("Where you keep your films", with the person's sections to choose from, and *Not now*) and the permissions in plain words. A pack that is refused every permission still installs, with the parts that need them not working. Nothing is linked to a record the person did not choose, and a link can be removed at any time.

## 4. Updating a format 4 pack

Updates are matched by `key` ([Updates](updates.md)), so:

- keep every section, field and starter entry **key**: a reference stays valid because its target keeps its key;
- if you remove a slot, remove everything that pointed at it: a reference field aimed at a slot the pack no longer declares becomes a text field, and the file is refused;
- a **new permission** (or a wider scope) in an update is asked for separately and is never applied by "update without asking";
- the library's pull request check compares an update with the published version and tells the reviewer about removed keys, changed field types, new or wider permissions, new slots and new links.

## 5. Limits, honestly

- References point at records **on the same device's data**: a link to a record that has not synced yet shows as "missing" until it arrives, then fixes itself.
- OpenTick warns before the person deletes a record that other records point at. If a linked record is gone anyway, the link shows as "missing": it is never turned into some other record.
- A pack file can reference only entries of itself; it cannot say "link to the task called Dentist".
- An older OpenTick (before 0.10.1) shows a warning for a format 4 pack and leaves out what it does not know (a reference field becomes plain text there, and the new actions and panels do nothing). `requires.app` says which version the pack was made for.
