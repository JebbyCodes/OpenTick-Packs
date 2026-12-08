# Permissions

A pack is data, so it can never *run* anything. A section can **declare** things that OpenTick then does for it (an action on an entry, a panel of related tasks, a reminder), and OpenTick does them only as far as the person has **allowed**. Most packs need no permission at all: sections, themes, icons and looks work without one.

## The principles

- **Nothing is allowed unless it is ticked.** Only a permission the pack marks `required` starts ticked, and the person can untick even that.
- **Each permission is one capability on one target.** There is no "everything in Tasks".
- **Narrow is better.** A permission can be limited to certain fields or to records the pack made itself, and is shown in plain words.
- **A pack works without them.** A pack that is refused a permission still installs, with the parts that need it not working.
- **They can be taken back at any time**, in *Settings → Sections & packs*, on the pack's *Permissions* button. A permission revoked on one device is revoked on all.

## Asking

```json
"permissions": { "sections": [
  { "id": "tasks", "reason": "So a book can have its own reading tasks.", "capabilities": [
    { "id": "search_records",      "scope": { "fields": ["title"] },                      "required": false, "reason": "Look up a task you already have by its title." },
    { "id": "view_record_summary", "scope": { "fields": ["title", "status", "due-date"] }, "required": false },
    { "id": "create_record",       "required": false },
    { "id": "complete_record",     "scope": { "records": "pack-created" },               "required": false }
  ] },
  { "id": "reminders", "capabilities": [ { "id": "create_reminder", "required": false } ] }
] }
```

| Target | Capabilities (and what can narrow them) |
| --- | --- |
| `tasks` | `discover_section`, `discover_fields`, `list_records`, `search_records` (fields: `title`, `tags`), `view_record_summary` (fields: `title`, `status`, `due-date`, `priority`, `tags`), `view_record_details`, `create_record`, `update_specific_fields` (fields; records), `delete_own_records`, `link_records`, `view_relationships`, `unlink_own_records`, `complete_record` (records), `reopen_record` (records), `extend_fields` |
| `notes` | `discover_section`, `discover_fields`, `list_records`, `search_records` (fields: `title`, `tags`), `view_record_summary` (fields: `title`, `tags`, `updated`), `view_record_details`, `create_record`, `update_specific_fields` (fields; records), `delete_own_records`, `link_records`, `view_relationships`, `unlink_own_records`, `extend_fields` |
| `habits` | `discover_section`, `list_records` (title only), `read_statistics` |
| `projects` | `discover_section`, `list_records` (title only), `search_records` (title only) |
| `countdowns` (0.10.1) | `discover_section`, `discover_fields`, `list_records`, `search_records` (title only), `view_record_summary` (`title`, `date`), `link_records`, `view_relationships`, `unlink_own_records` |
| `slot:<name>` (0.10.1) | A section the person chose for one of the pack's [slots](format-4.md): `discover_section`, `discover_fields`, `list_records`, `search_records` (title), `view_record_summary` (`title`, `done`), `view_record_details`, `create_record`, `update_specific_fields` (`title`, `done`, `notes`), `delete_own_records`, `link_records`, `view_relationships`, `unlink_own_records`, `complete_record`, `reopen_record`. The permission is for the section they chose, never for a section the pack names. |
| `pack:<id>` | Another installed pack's sections: `discover_section`, `list_records`, `search_records` (title), `view_record_summary` (title, done) |
| `reminders` | `create_reminder`, `view_own_reminders`, `view_user_reminders`, `edit_own_reminders`, `edit_user_reminders`, `cancel_own_reminders`, `cancel_user_reminders`, `snooze_dismiss` |
| `buttons` | `add_buttons` |

`habits` and `projects` gained `link_records`, `view_relationships` and `unlink_own_records` in 0.10.1 (format 4). **There is no target for Contacts**: a pack cannot search, list or link a person's contacts; a [reference field](format-4.md) can point at one, and then the *person* picks which.

**Scopes** make a permission smaller. `fields` says which fields may be read or changed. `records` is `pack-created` (only records this pack made through OpenTick, as OpenTick recorded it, never as the pack says) or `pack-linked` (records the pack's own entries are linked to). A capability that does not exist, a field that cannot be shared or a record rule that is not supported is **left out with a warning**, never silently widened. There are at most 12 permission groups and 24 capabilities in each.

## Permissions you do not have to write

Two kinds of pack part need exactly one permission each, and **OpenTick adds the request to the install screen for you**, so a pack that uses only these has no `permissions` block at all:

| The pack has | OpenTick asks for |
| --- | --- |
| `buttons` | `buttons.add_buttons`: "To show the quick buttons this pack adds." |
| `extends` on tasks or notes | `tasks.extend_fields` or `notes.extend_fields`: "To show the extra fields this pack adds to your tasks." |

[Icon packs](icons.md), [themes](themes.md), [looks](look.md) and [bundles](bundles.md) ask for nothing.

## How the person decides

The preview shows every permission with what it reads or changes and why. They can change any of them later, and take one back at any moment. Decisions are stored with the rest of their data, so they are synced and sealed like it, and a permission revoked on any device is revoked everywhere. A device that joins an account after permissions were decided asks the person to review them once before they apply there.

**Enforcement is in OpenTick, not on the screen.** Every call a pack's declarations lead to asks the permission check first. A switched-off or removed pack, a revoked permission or a field outside its scope is refused whatever called it, and the refusal is written to the pack's **Activity** list, which records what each pack did or was refused, with the permission involved but **never the contents** of a task, note or reminder. A task or note a pack created can be undone from there.

## Advice for authors

- Ask only for what your actions, panels and reminders use. The library's checks refuse a pack whose actions need a permission it does not list.
- Make every permission optional (`"required": false`), and make the pack useful without any of them.
- Narrow each one: list the `fields` it needs (task titles, not whole tasks), and use `"records": "pack-created"` when it only has to touch what it made itself.
- Avoid `view_record_details`, `list_records`, `update_specific_fields` and the delete permissions unless the pack truly cannot work without them, and say why in `reason`, in words the person will understand.

The automatic checks confirm that OpenTick reads the file as written. They do not judge whether the permissions are sensible, so a person reads that part of every pull request.
