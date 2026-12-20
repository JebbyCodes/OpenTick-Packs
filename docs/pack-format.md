# The pack format

A pack is one JSON file. OpenTick reads it, builds a **clean copy** that holds only what the format knows, and tells the person about everything it had to leave out. A pack is **data**: nothing in it is run and nothing is inserted as HTML, with one exception that the person has to turn on themselves, a [panel with code](panels.md#panels-with-code) (format 6), which runs in a sandbox with no internet.

## Top-level keys

| Key | Meaning |
| --- | --- |
| `opentick` | Always `"pack"`. A file without it is refused. |
| `format` | `1` to `6`; see below. Use the lowest number that holds everything in the pack. |
| `id` | Lower-case words joined by hyphens, 40 characters at most. It is the file's name in the library and the source of the pack's code. **Never change it.** |
| `name` | What people see (60 characters). |
| `version` | `1.2.3`. Raise it whenever the pack changes. |
| `author`, `description` | Shown in the preview (60 and 300 characters). |
| `license` | The licence the pack is shared under. The library accepts `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `ISC` and `Unlicense`. |
| `homepage` | Optional link, `https://` or `http://`. |
| `requires` | `{ "app": "0.10.0" }`: the OpenTick version the pack was made for. An older app shows a **warning** and lets the person continue; see [Updates](updates.md#when-the-versions-do-not-match). |
| `tags` | The library only: one to six lower-case topics. The app ignores them. |
| `sections` | [Sections](sections.md), each with an optional [look](look.md). |
| `themes` | [Themes](themes.md). |
| `extends` | [Extra fields on tasks and notes](task-fields.md). |
| `buttons` | [Quick buttons](buttons.md). |
| `icons` | [Icon sets](icons.md). |
| `permissions` | What the pack may do with Tasks, Notes, reminders and so on: [Permissions](permissions.md). |
| `panels` | Pieces drawn inside the app: the real Focus timer, a live list, or a panel with its own code. Format 6: [Panels](panels.md). |
| `draw` | A kit for the drawing editor: palettes, papers and stencils. Format 6: [Drawing](drawing.md). |

A pack must hold at least one of `sections`, `themes`, `extends`, `buttons`, `icons`, `panels` or `draw`.

## Format numbers

| Format | Adds | OpenTick |
| --- | --- | --- |
| `1` | Sections with plain fields and starter entries; themes made of colours. | 0.9.0 and later |
| `2` | Advanced fields (descriptions, ranges, formats, conditions, groups, templates, calculated fields), actions, related entries, reminders, permissions. | 0.9.1 and later |
| `3` | `extends`, `buttons`, `icons`, a section's `ui`, a theme's `css` and `options`, and updating a pack in place. | 0.10.0 and later |
| `4` | `reference` fields, `permissions.slots`, the `link_record` action, related panels and permissions that point at a slot or at `habits`, `projects`, `contacts` and `countdowns`. See [Format 4](format-4.md). | 0.10.1 and later |
| `5` | Read and write every section (0.10.2): the targets `classes`, `lessons`, `periods`, `timezones`, `templates`, `lists`, `slots` and `contacts`; write capabilities on `habits`, `projects` and `countdowns`; `delete_records`; the scope `all`; the actions `create_record`, `edit_record`, `update_linked` and `delete_record`; related panels that show a whole section; references to the new sections; the task fields `kind` and `class`. See [Format 5](format-5.md). | 0.10.2 and later |
| `6` | **Panels** (the real Focus timer, live lists, panels with sandboxed code), a **drawing kit** and the `drawings` section, **themes that change fonts, sounds, layout, Glass and more**, **keep in step** rules, and ten more sections a pack can reach (`focus`, `calendar`, `stats`, `history`, `boards`, `daysoff`, `drawings`, `files`, `tags`, `settings`). See [Format 6](format-6.md). | 0.11.0 and later |

New OpenTick versions keep reading every earlier format. A pack that uses nothing new stays at the lower number and works in every version that reads packs. A pack that says a lower number than it needs is still read, but the app warns about it and **the library refuses it**: an older OpenTick would otherwise add the pack and quietly leave parts out. A format *newer* than the app knows opens with a **warning** and the parts the app recognises, never an error.

## Limits

| What | Limit |
| --- | --- |
| Sections | 12, each with up to 24 fields and 500 entries |
| Choices in one field | 30 |
| Themes | 6, each with up to 12 options |
| Sets of extra fields | 4 |
| Quick buttons | 6 |
| Icon sets | 3, each with up to 300 icons of at most 6,000 characters |
| Panels | 6, each with up to 40 KB of `html`, 40 KB of `css` and 100 KB of `js`: see [Panels](panels.md#limits) |
| Drawing kit | 12 palettes, 12 papers and 40 stencils: see [Drawing](drawing.md#the-draw-kit) |
| Keep-in-step rules | 4 per section |
| File size | 2 MB in the app; 400 KB in the library |

When a pack is over a limit the app reads what fits and says what it left out.

## How OpenTick reads a pack

`packClean` builds a new object from the file: keys the format does not name are not copied, text is cleaned of control characters and cut to length, colours and links are checked, entry values are cut to their field's type, drawings are rebuilt from an allow-list of shapes, and anything that does not fit is dropped with a **warning** in the preview. The library's checks require **no warnings**, because a warning means the file does not say what its author thought it said.

What a pack **cannot** do, whatever it contains:

- run code, except in a [panel with code](panels.md#panels-with-code) that the person has turned on, in a sandbox that cannot reach the internet or anything else of the app beyond the pack's permissions; load scripts, fonts or pictures from the internet, or contact any server;
- read or change anything the person has unless they allow a specific permission;
- change the theme they are using, hide the app's own controls or cover the screen. The look of a section is drawn by OpenTick from a few choices, and a theme's CSS is cleaned and fenced in to that theme.

## Stable keys

`key` is how an update recognises what it already has. Give one to:

- every **section** (`"key": "projects"`),
- every **field** (`"key": "pages-read"`),
- every starter **entry** (`"key": "welcome"`),
- every **button** (`"key": "idea"`, which also becomes the button's id) and every set of extra fields or icons (`"key"`).

Keys are lower-case letters, digits and hyphens (fields also allow `_`). They are never shown to people, and they are never changed once published. A section without a `key` gets one made from its name, which breaks when the name changes. See [Updates](updates.md).
