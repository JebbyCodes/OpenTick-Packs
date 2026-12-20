# Permissions

A pack is data, so it can never *run* anything on its own (the one exception, a [panel with code](panels.md#panels-with-code), is switched on by the person and uses only the permissions on this page). A section can **declare** things that OpenTick then does for it (an action on an entry, a panel of related tasks, a reminder), and OpenTick does them only as far as the person has **allowed**. Most packs need no permission at all: sections, themes, icons and looks work without one.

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
| `tasks` | `discover_section`, `discover_fields`, `list_records`, `search_records` (fields: `title`, `tags`), `view_record_summary` (fields: `title`, `status`, `due-date`, `priority`, `tags`, and from 0.10.2 `kind`, `class`), `view_record_details`, `create_record`, `update_specific_fields` (fields, which now include `kind` and `class`; records), `delete_own_records`, `delete_records` (0.10.2; records), `link_records`, `view_relationships`, `unlink_own_records`, `complete_record` (records), `reopen_record` (records), `extend_fields` |
| `notes` | `discover_section`, `discover_fields`, `list_records`, `search_records` (fields: `title`, `tags`), `view_record_summary` (fields: `title`, `tags`, `updated`), `view_record_details`, `create_record`, `update_specific_fields` (fields; records), `delete_own_records`, `delete_records` (0.10.2; records), `link_records`, `view_relationships`, `unlink_own_records`, `extend_fields` |
| `habits` | `discover_section`, `list_records` (title only), `search_records` (`title`, `period`), `view_record_summary` (`title`, `color`, `period`, `goal`, `done-today`), `read_statistics`, and from 0.10.2 `create_record`, `update_specific_fields` (`title`, `color`, `period`, `goal`), `delete_own_records`, `delete_records`, `complete_record`, `reopen_record` (the habit's day), `link_records`, `view_relationships`, `unlink_own_records` |
| `projects` | `discover_section`, `list_records` (title only), `search_records` (title only), `view_record_summary` (`title`, `color`), `link_records`, `view_relationships`, `unlink_own_records`, and from 0.10.2 `create_record`, `update_specific_fields` (`title`, `color`), `delete_own_records`, `delete_records` |
| `countdowns` | `discover_section`, `discover_fields`, `list_records`, `search_records` (title only), `view_record_summary` (`title`, `date`, `time`, `color`), `link_records`, `view_relationships`, `unlink_own_records`, and from 0.10.2 `create_record`, `update_specific_fields` (`title`, `date`, `time`, `color`, `note`), `delete_own_records`, `delete_records` |
| `contacts` (0.10.2) | `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`), `view_record_summary` (`title` by default; `organisation`, `role`, `email`, `phone`, `birthday`, `address`, `website`, `tags` are *personal details*), `view_record_details`, `create_record`, `update_specific_fields` (`title`; the personal details and `notes` only when listed), `delete_own_records`, `delete_records`, `link_records`, `view_relationships`, `unlink_own_records` |
| `classes` (0.10.2) | The classes of the Classes timetable: `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `short`, `room`, `teacher`), `view_record_summary` (`title`, `short`, `room`, `color`, `teacher`), `create_record`, `update_specific_fields` (`title`, `short`, `room`, `color`), `delete_own_records`, `delete_records`, `link_records`, `view_relationships`, `unlink_own_records` |
| `lessons` (0.10.2) | `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `room`, `teacher`), `view_record_summary` (`title`, `class`, `day`, `period`, `start`, `end`, `room`, `week`, `teacher`), `create_record`, `update_specific_fields` (`class`, `day`, `period`, `room`, `week`), `delete_own_records`, `delete_records`, `link_records`, `view_relationships`, `unlink_own_records` |
| `periods` (0.10.2) | Lesson times: `list_records`, `search_records` (`title`), `view_record_summary` (`title`, `start`, `end`, `break`), `create_record`, `update_specific_fields` (same fields), `delete_own_records`, `delete_records`, and the linking capabilities |
| `timezones` (0.10.2) | `list_records`, `search_records` (`title`, `zone`), `view_record_summary` (`title`, `zone`), `create_record`, `update_specific_fields` (`title`, `zone`), `delete_own_records`, `delete_records`, and the linking capabilities |
| `templates` (0.10.2) | Note templates: `list_records`, `search_records` (`title`, `tags`), `view_record_summary` (`title`, `tags`), `view_record_details`, `create_record`, `update_specific_fields` (`title`, `tags`, `body`), `delete_own_records`, `delete_records`, and the linking capabilities |
| `lists` (0.10.2) | Task lists: `list_records`, `search_records` (`title`), `view_record_summary` (`title`, `color`), `create_record`, `update_specific_fields` (`title`, `color`), and the linking capabilities. **No delete permission exists for lists.** |
| `slots` (0.10.2) | Weekly slots: `list_records`, `search_records` (`title`, `location`), `view_record_summary` (`title`, `days`, `start`, `end`, `location`, `color`), `view_record_details`, `create_record`, `update_specific_fields` (`title`, `days`, `start`, `end`, `location`, `color`, `notes`), `delete_own_records`, `delete_records`, and the linking capabilities |
| `focus` (0.11.0) | The Focus timer: `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `state`, `mode`, `command`), `view_record_summary` (`title`, `state`, `mode`, `seconds-left`, `total-seconds`, `running`, `command`, `task`, `focus-minutes`, `short-minutes`, `long-minutes`, `sessions-today`, `minutes-today`, `minutes`, `date`), `create_record` (log a finished session), `update_specific_fields` (`mode`, `running`, `command`, `task`, `focus-minutes`, `short-minutes`, `long-minutes`, `minutes`, `date`), and the linking capabilities. **No delete permission exists for Focus.** |
| `calendar` (0.11.0) | `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `kind`), `view_record_summary` (`title`, `date`, `start`, `end`, `kind`, `source`), and the linking capabilities. Read only. |
| `stats` (0.11.0) | The Statistics page: `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`), `view_record_summary` (`title`, `tasks-done`, `tasks-open`, `tasks-overdue`, `focus-minutes`, `focus-sessions`, `habit-check-ins`), and the linking capabilities. Read only. |
| `history` (0.11.0) | `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `action`, `kind`), `view_record_summary` (`title`, `action`, `kind`, `date`, `time`), and the linking capabilities. Read only. |
| `boards` (0.11.0) | Kanban boards: `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `move-card`), `view_record_summary` (`title`, `columns`, `cards`, `move-card`), `update_specific_fields` (`title`, `move-card`), and the linking capabilities |
| `daysoff` (0.11.0) | Days off and cancelled lessons: `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `kind`), `view_record_summary` (`title`, `kind`, `from`, `to`, `lesson`, `date`, `color`), `create_record`, `update_specific_fields` (`title`, `from`, `to`, `lesson`, `date`, `color`), `delete_own_records`, `delete_records`, and the linking capabilities |
| `drawings` (0.11.0) | `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `background`, `markdown`), `view_record_summary` (`title`, `width`, `height`, `paper`, `background`, `strokes`, `updated`, `shown-in`, `markdown`), **`view_record_details`** (the picture and the strokes), `create_record`, `update_specific_fields` (`title`, `width`, `height`, `paper`, `background`, `svg`, `strokes-json`), `delete_own_records`, `delete_records`, and the linking capabilities. See [Drawing](drawing.md). |
| `files` (0.11.0) | Attached files: `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `type`), `view_record_summary` (`title`, `type`, `size`, `added`, `attached-to`), and the linking capabilities. Read only, and **never the contents of a file**. |
| `tags` (0.11.0) | `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`), `view_record_summary` (`title`, `color`, `uses`), `create_record`, `update_specific_fields` (`title`, `color`), `delete_own_records`, `delete_records`, and the linking capabilities |
| `settings` (0.11.0) | A short, safe list of preferences: `discover_section`, `discover_fields`, `list_records`, `search_records` (`title`, `theme`, `time-format`, `week-start`, `date-style`, `spacing`), `view_record_summary` (`title`, `theme`, `time-format`, `week-start`, `date-style`, `spacing`, `reduce-effects`, `sound`, `volume`), `update_specific_fields` (`theme`, `time-format`, `week-start`, `date-style`, `spacing`, `reduce-effects`, `sound`, `volume`). **Nothing about keys, passwords, sync, encryption or an account can be read or changed, and records cannot be made or deleted.** |
| `slot:<name>` (0.10.1) | A section the person chose for one of the pack's [slots](format-4.md): `discover_section`, `discover_fields`, `list_records`, `search_records` (title), `view_record_summary` (`title`, `done`), `view_record_details`, `create_record`, `update_specific_fields` (`title`, `done`, `notes`), `delete_own_records`, `link_records`, `view_relationships`, `unlink_own_records`, `complete_record`, `reopen_record`. The permission is for the section they chose, never for a section the pack names. |
| `pack:<id>` | Another installed pack's sections: `discover_section`, `list_records`, `search_records` (title), `view_record_summary` (title, done) |
| `reminders` | `create_reminder`, `view_own_reminders`, `view_user_reminders`, `edit_own_reminders`, `edit_user_reminders`, `cancel_own_reminders`, `cancel_user_reminders`, `snooze_dismiss` |
| `buttons` | `add_buttons` |

The ten sections marked 0.11.0 are [format 6](format-6.md): a pack that names one is format 6. Two of them, **`focus`** (the timer) and **`settings`**, are the app's own state, not a list of records a pack made, so what they let a pack *change* is always "any of your records" and is shown as *Wide*. A change to `settings` changes the person's own app (their theme, their time format), so a pack should ask for it only to offer a clear, visible feature.

`habits`, `projects` and `countdowns` gained linking in 0.10.1 (format 4); in 0.10.2 (format 5) every section above gained the capabilities that read and write it, as [Format 5](format-5.md) explains. **Contacts are reachable, but fenced**: only the name (`title`) unless the pack lists more, and every other contact field is a *personal detail* the person must allow on its own. A [reference field](format-4.md) never needs a permission: the *person* picks the record.

**Scopes** make a permission smaller. `fields` says which fields may be read or changed. `records` is `pack-created` (only records this pack made through OpenTick, as OpenTick recorded it, never as the pack says), `pack-linked` (records the pack's own entries are linked to) or, from 0.10.2, `all` (any record of that section: the widest scope, never ticked for the person on the install screen, marked *Wide*, and confirmed again when allowed later; narrowing it applies at once, widening it asks again). A capability that does not exist, a field that cannot be shared or a record rule that is not supported is **left out with a warning**, never silently widened. There are at most 12 permission groups and 24 capabilities in each.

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
- A panel with code uses **your** permissions and no others, so everything it needs must be asked for here, narrowly, like any other part of a pack (see [Panels](panels.md#panels-with-code)).
- Avoid `view_record_details`, `list_records`, `update_specific_fields`, the delete permissions, the scope `all` and any personal detail of a contact unless the pack truly cannot work without them, and say why in `reason`, in words the person will understand.

Every call is refused while the vault is locked, and every call, allowed or refused, appears in the pack's Activity list (what was asked and the result, never the contents).

The automatic checks confirm that OpenTick reads the file as written. They do not judge whether the permissions are sensible, so a person reads that part of every pull request.
