# Panels

> **Early stage.** Panels are new in OpenTick 0.11.0 (format 6). Updates made at this stage **may introduce breaking changes**: the `ot` calls, the allowed tags and the limits on this page can still change.

A **panel** is a piece of a pack that is drawn *inside the app*: on the page of one of the pack's own sections, or on top of (or under) one of OpenTick's own pages, such as the Focus tab. Panels are how a pack can show **the real Focus timer**, a live list of tasks, one number from the statistics, a drawing, or something the pack draws itself.

A panel comes in two kinds:

| Kind | What it is | Code? |
| --- | --- | --- |
| **Embed** | A live part of the app that **OpenTick draws**: the pack only says *what* to show, in a few words of data. | None. |
| **Panel with code** | The pack's own `html`, `css` and `js`, run in a sandbox. For anything an embed cannot say. | Yes: off until the person turns it on. |

Both live in a top-level `panels` list. A pack may have up to **6** panels.

```json
"panels": [
  { "id": "timer", "name": "Focus timer",
    "place": { "page": "focus", "at": "top" },
    "embed": { "type": "focus.timer", "controls": true, "today": true } },

  { "id": "counter", "name": "Task counter",
    "place": { "section": "notes", "at": "top" }, "height": 160,
    "html": "<p>Counting…</p>", "css": "p{margin:0}", "js": "ot.on('ready', () => ot.render('<p>Hello</p>'));" }
]
```

A complete, tested example with the Focus timer, a list of tasks and a panel with code is [example-panels.json](examples/example-panels.json).

## Where a panel goes

`place` says where, and `at` says whether it is above (`"top"`, the default) or below (`"bottom"`) what the page already shows.

| `place` | The panel appears |
| --- | --- |
| `{ "section": "<key>" }` | on the page of **one of the pack's own sections**. The key has to be one of the pack's `sections`. |
| `{ "page": "<page>" }` | on **one of OpenTick's own pages**: `home`, `tasks`, `notes`, `calendar`, `timetable`, `gantt`, `matrix`, `habits`, `focus`, `templates`, `countdowns`, `zones`, `kanban`, `contacts`, `stats` or `history`. |

A panel that names a page or a section that does not exist is left out, with a warning. A panel with neither a `page` nor a `section` goes on the pack's first section (and is left out if the pack has none). Every panel carries the words *from <pack name>* so a person always knows who put it there, and a **⋯** menu with *About this panel*.

Each panel has a `name` (up to 40 characters, required) and an `id` (lower-case letters, digits and hyphens, 24 characters at most; made up for you if it is missing). **Never change an `id`**: the person's decision to run a panel's code is kept under it.

## Embeds

An embed is drawn by OpenTick in the colours of the current theme and **kept up to date by it**. It only ever shows what the pack has been [allowed](permissions.md) to see: when the answer is no it shows the reason and a **Review permissions** button instead.

### `focus.timer`: the real Focus timer

```json
{ "type": "focus.timer", "controls": true, "today": true }
```

The same timer as on the Focus page: a ring, the time left, the mode (*Focus*, *Short break*, *Long break*), and, if you ask for them, **Start / Pause**, **Skip** and **Reset** buttons and today's sessions and minutes. `controls` and `today` are both on unless you say `false`.

| It needs (target `focus`) | For |
| --- | --- |
| `view_record_summary` for `seconds-left` and `total-seconds` | the ring and the time. Without these the panel says it is not allowed to show the timer. |
| `view_record_summary` for `state`, `mode`, `running`, `sessions-today`, `minutes-today` (each optional) | the mode name, the paused label, today's line. |
| `update_specific_fields` for `running` | Start and Pause |
| `update_specific_fields` for `command` | Skip and Reset |

A button only appears when the pack may use it. Pressing one is the person's own press, and is written down in the pack's **Activity** list like any other action.

### `records`: a live list

```json
{ "type": "records", "target": "tasks", "fields": ["title", "due-date"], "limit": 5, "title": "Next up" }
```

A list of records of any [section a pack can reach](sections.md#the-sections-a-pack-can-reach-format-6): up to **4** fields and **20** records (default 8). Each row opens the record when pressed. It needs `list_records` and `view_record_summary` for the fields it shows.

### `value`: one number or word

```json
{ "type": "value", "target": "stats", "id": "today", "field": "tasks-done", "label": "Done today", "suffix": "tasks" }
```

One field of one record (a statistic, a setting, a count): `target`, `id` (the record) and `field` are all required; `label` (40 characters) and `suffix` (12) are optional. It needs `view_record_summary` for that one field.

### `drawing`: a drawing or a stencil

```json
{ "type": "drawing", "stencil": "mind-map", "height": 220 }
```

Either `"stencil"`, the `id` of a stencil in **the pack's own [drawing kit](drawing.md)** (no permission needed: it is the pack's own), or `"id"`, the id of **one of the person's drawings** (this needs `drawings.view_record_details`, "read in full"). `height` is 80 to 600 px (default 220).

### `text`: some words

```json
{ "type": "text", "title": "How to use this", "text": "Press the button below to add a task." }
```

Up to 600 characters of plain text, with an optional title. It needs no permission.

## Panels with code

If an embed cannot say what you want, a panel can carry its own **`html`** (up to 40 KB), **`css`** (40 KB) and **`js`** (100 KB). `height` is the **most** the panel may grow to (80 to 900 px, default 360); the panel starts small and grows to fit what it draws.

**This is the only place in the whole pack format where a pack carries code**, so it is boxed in on every side. What follows is exactly what OpenTick does, so you know what you can rely on and a reviewer knows what to read.

### What the person sees

- **Nothing runs until the person turns it on.** Until then the panel shows *"<Panel> runs code from the pack “<Pack>”. The code cannot reach the internet or anything of OpenTick except what the pack has been allowed to do. It does nothing until you turn it on, on this device."* and a **Turn it on** button.
- It is turned on **for this device only** and **for exactly this code**. Another device asks again; so does a new version of the pack whose `html`, `css` or `js` changed. (Changing only a panel's `name` or `place` does not.)
- It stays under the pack's [permissions](permissions.md). A panel cannot do anything its pack was not allowed to do, and the person can stop its code at any time, in the panel's **⋯** menu or in *Settings → Sections & packs → Pack panels*, which lists every panel of every pack.
- A panel that misbehaves (it sends hundreds of messages a second, say) is **stopped and switched off** with a note on the page.

### How the box works

1. The panel's page is an **iframe with `sandbox="allow-scripts"` and nothing else**, so it is a stranger to OpenTick: no cookies, no storage, no way to see the page around it.
2. Its **Content-Security-Policy** allows nothing from the network: no `fetch`, no sockets, no frames, no forms, no fonts or pictures except `data:`. Even code that tried could not send a byte out.
3. Your `js` does not even run in that page. It runs in a **Worker** the page makes (no screen, no links, no way to navigate) after the dangerous globals were taken away: `fetch`, `XMLHttpRequest`, `WebSocket`, `EventSource`, `importScripts`, `Worker`, `SharedWorker`, `indexedDB`, `caches`, `BroadcastChannel`, `RTCPeerConnection`, `WebTransport`, `Request` and `Response`.
4. The Worker **draws by sending HTML**. The page rebuilds it from an allow-list (below) and tells the Worker what was clicked or typed.
5. The Worker reaches the app **only** through `ot.call()` (and the shortcuts for it), which OpenTick answers through the same permission check as every other thing a pack does.

### What a panel may draw

The HTML you send to `ot.render()` (and the `html` field) is rebuilt from a fixed list, so what is not on it simply does not appear:

- **Tags:** `a abbr b blockquote br button caption code col colgroup dd del details div dl dt em figcaption figure h1–h6 hr i img input ins kbd label legend li mark meter ol optgroup option p pre progress q s samp select small span strong sub summary sup table tbody td textarea tfoot th thead tr u ul`, and a set of SVG shapes (`svg g path circle ellipse rect line polyline polygon text tspan` and gradients). Never a script, a style sheet, a form, an iframe or a canvas.
- **A link is only text.** `<a>` becomes a styled span that cannot navigate anywhere.
- **Pictures** only as `data:image/png|jpeg|gif|webp|svg+xml;base64,…` of under 400 KB.
- **Attributes:** a fixed list (`class`, `id`, `title`, `role`, `type`, `value`, `placeholder`, … and `data-*` and `aria-*`). No event attributes, no `href`, no `src` except as above.
- **`style`** attributes only with plain values (no `url()`, `expression`, `@`, backslashes or `attr()`), 800 characters at most.
- **Size:** at most 3,000 elements, 24 levels deep, 200 KB for one `ot.render()`.

Your `css` is cleaned like a theme's CSS: nothing that loads, runs or binds survives, and `@font-face` only from `data:`.

### What a panel may ask: `ot`

Inside the code, one global, **`ot`** (also called `opentick`), is all there is.

| Call | Does |
| --- | --- |
| `ot.render(html)` | Draws `html` (rebuilt from the allow-list above) in the panel. Call it again to redraw. |
| `ot.on(type, [name], fn)` | Runs `fn` when something happens. `type` is `ready`, `click`, `input`, `change`, `enter`, `escape` or `theme`. `name` picks an element: put `data-ot="name"` on it. `fn` gets `{ name, value, checked, data, key }`; `data` is the element's own `data-*` attributes. |
| `ot.every(ms, fn)` | Runs `fn` every `ms` milliseconds (250 at the quickest). |
| `ot.toast(text)` | Shows a short message (120 characters). |
| `ot.theme` | The theme's colours as CSS variables, kept current. Your page already has them, so `var(--acc)`, `var(--text)`, `var(--bg)`, `var(--card)`, `var(--line)`, `var(--muted)`, `var(--hover)` and `var(--on-acc)` just work. |
| `ot.call(name, ...args)` | The one door to the app. The shortcuts below are the same thing. |

The calls, with what they **answer** (always `{ ok: true, … }`) and the permission each needs on the section:

| Call | Answers | Needs |
| --- | --- | --- |
| `ot.discover(section)` | `name`, `exists` | `discover_section` |
| `ot.fields(section)` | `fields`: `[{ key, name, type }]` | `discover_fields` |
| `ot.list(section, { limit })` | `records`: `[{ id }]` (up to 200, default 100) | `list_records` |
| `ot.search(section, text, { limit })` | `records` whose allowed fields contain every word (up to 20) | `search_records` |
| `ot.table(section, fields, { limit })` | `records` with those fields (up to 12 fields and 200 records), written down once in the Activity list, not once per record | `list_records` and `view_record_summary` |
| `ot.browse(section, { fields, limit })` | `records`, sorted by title (up to 50) | `list_records` and `view_record_summary` |
| `ot.summary(section, id, fields)` | `record` with the allowed fields | `view_record_summary` |
| `ot.details(section, id)` | `record` with every field | `view_record_details` |
| `ot.stats(section, id)` | `stats` of a habit (streak, done this period, goal) | `read_statistics` |
| `ot.create(section, data)` | `id` of the new record | `create_record` |
| `ot.update(section, id, data)` | | `update_specific_fields` for each field named in `data` |
| `ot.complete(section, id)`, `ot.reopen(section, id)` | | `complete_record`, `reopen_record` |
| `ot.remove(section, id)` | | `delete_own_records` or `delete_records` (and the person is asked) |

The first argument is always **the section** (`'tasks'`, `'focus'`, `'drawings'`, `'pack:<id>'`, …), exactly as in a pack's [permissions](permissions.md). The calls down to `ot.stats` only read. `create`, `update`, `complete`, `reopen` and `remove` change something, so they are held to the rule below that they must follow a press. Examples:

```js
const r = await ot.table('tasks', ['title', 'due-date']);          // needs list_records + view_record_summary
if (r.ok) ot.render('<p>' + r.records.length + ' tasks</p>');
else ot.render('<p>Not allowed yet: ' + r.why + '</p>');

ot.on('click', 'add', async () => {                                  // <button data-ot="add">
  const made = await ot.create('tasks', { title: 'Added by my panel' }); // needs create_record
  ot.toast(made.ok ? 'Added.' : made.why);
});
```

Every call **answers `{ ok: true, … }` or `{ ok: false, why }`** and never throws: `why` is a sentence meant for the person. Remember to put what you show through an escape function: the page rebuilds your HTML from an allow-list, but a record's title could still contain `<b>` that you did not mean as markup.

### The rules every call is held to

- **Nothing is allowed unless the person allowed it.** Same check, same scopes (fields, records), same refusal wording as for every other part of a pack.
- **A panel can change something only right after the person did something in it**: a real click, tap or key press, as the frame itself can tell (code in the Worker cannot fake it). Up to two changes in the second and a half that follow. Reading needs no press.
- **A deletion is asked about first**, whatever the code says: *"Delete “…”? A pack panel asked for this."*, and can be undone from the pack's Activity list.
- **A budget:** 20 calls a second and 240 a minute for each panel. Over it, a call is answered *"This panel is asking too often."*
- **A call that gets no answer in 15 seconds** is answered `{ ok: false, why: 'No answer.' }`.
- **While the vault is locked, every call is refused.**
- Every call, allowed or refused, is written to the pack's **Activity** list (the permission and the result, never the contents).
- A panel for a pack that is switched off or removed does nothing.

### Advice for authors

- **Prefer an embed** whenever one says what you want. It needs no consent, adapts to every theme and cannot be a source of bugs.
- Ask for the narrowest permissions that work and make them optional; draw a helpful message from `r.why` when a call is refused instead of an empty panel.
- Keep `js` small and read-only where you can. A reviewer reads **every line** of every panel with code before the pack is published (see [Publishing](publishing.md)).
- Do not rely on a particular colour: use the theme's variables so your panel is readable in light, dark, Glass and every pack theme.
- Test with the permissions **off** as well as on.

## What the library checks

The library's checks read your file the way OpenTick does, and **anything OpenTick had to leave out and warn about fails the check**: a panel on a page that does not exist, a panel in a section the pack does not have, an embed OpenTick cannot use, a panel with neither an embed nor code, a panel with code over its limit. Fix the file until OpenTick reads all of it.

A pack with panels *with code* also gets a **note for the reviewer** on its pull request, naming the panels (*"… run their own code. It runs in a sandbox without internet and only does what the pack's permissions allow, but the reviewer reads every line before publishing."*), and a second note if the pack asks for no permission at all, since then the code can only draw what it was given.

## Limits

| What | Limit |
| --- | --- |
| Panels in one pack | 6 |
| `html`, `css` | 40 KB each |
| `js` | 100 KB (a longer panel is left out, not cut) |
| `height` | 80 to 900 px |
| Panel name | 40 characters |
| Embed `records` | 4 fields, 20 records |
| Embed `text` | 600 characters |
| One `ot.render()` | 200 KB, 3,000 elements |
