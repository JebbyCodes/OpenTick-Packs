# Updates

A pack is **updated in place, never copied**. Adding a pack whose `id` is already installed updates it, and **everything the person made stays**.

## What an update does

A pack's id says which pack it is. When a newer version arrives, OpenTick lines it up with what is installed using the stable `key`s the pack gives its parts:

- A **section** is matched by its `key` (or, failing that, its name). The pack's definitions replace the old ones.
- A **field** is matched by its `key` (or, failing that, by name and type).
- A starter **entry** with a `key` the person does not have yet is added. Entries they already have are never touched.
- **Extra fields on tasks and notes, icon sets and buttons** are matched by their `key` too.
- **Panels** (format 6) are matched by their `id`, and a **drawing kit** by the `id` of each palette, paper and stencil.

**What stays:** their entries and everything typed in them, their own fields, their choice of view, sort and grouping (kept whenever they changed it away from what the pack had set), their theme choice, their icon-set choice, the position of their buttons, and their permission decisions. A section or field the new version no longer has is **kept as theirs**.

**A panel with code is never switched on by an update.** The person's decision to run it is kept for *exactly that code*, on that device. When an update changes a panel's `html`, `css` or `js` (or adds a panel with code), the update screen says so (*"The code of the panel “Counter” changed: it is switched off until you look at it and turn it on again"*) and the panel stays off until the person turns it on again. An update that only changes a panel's name or place keeps it on. Updates that are installed without asking never turn code on either.

Before anything is changed the update screen lists, in plain words, what is new, what changed and what is not in this version any more, and asks for any new permission separately. Nothing is added that was not shown.

## Updating a pack you made

1. Keep every `key`. If you rename a field's `name`, keep its `key` and the update still matches it. If you change a `key`, it is a different field.
2. **Raise `version`**. The library's checks insist, and it is what tells people there is something new.
3. Add new starter entries with new `key`s if you want existing users to receive them. Changing an existing entry's text does not change the copy they have.
4. If you start using something from a newer format, raise `format` and `requires.app`.
5. **Never change a panel's `id`**, or the person has to turn it on again whatever the code says, and keep a drawing kit's `id`s the same so people's choices still line up.

Removing a field from a pack is safe: people keep it, and what they typed in it.

### What the library's check tells the reviewer about an update

A pull request that changes a published pack or bundle gets **every check a new one gets** (the whole file is read again by OpenTick and judged by the same rules) **and** is compared with the version that is published. The comment on the pull request lists, under *For the reviewer*, what installed copies are affected by: a section, field, theme, icon set or button that is no longer there; a section whose key changed (installed copies would get a second section instead of an update: keep the old key); a field whose type changed; a new action; a **new or wider permission**; a new slot; a new link; a changed licence; and, for a bundle, packs added or dropped. None of these stops the pull request (a reviewer decides), but a version that is not raised does.

## When the versions do not match

A version is **never an error**. The person always gets to continue:

| Situation | What happens |
| --- | --- |
| The pack says `requires.app` is newer than the app. | A **warning** in the preview: "Made for OpenTick 0.10.0 or newer, and this is 0.9.1. It should still work, but some parts may be missing or look different." They can continue. |
| The pack's `format` is newer than the app understands. | A warning, and the pack opens with the parts the app recognises. |
| The pack is an **older** version than the one installed. | The update screen asks first, so an old file cannot silently replace a newer pack. |
| The pack is the **same** version. | It is shown as already installed. |

OpenTick versions before 0.10 refuse a pack of a format they do not know and say a newer OpenTick is needed; nothing is added.

## Checking for updates

Update checks are **off by default**. In *Settings → Sections & packs*:

- **Check for pack updates automatically (about once a day)** is a switch, off until the person turns it on. *Check now* does one check on request.
- **Install updates without asking, only when they need no new permission** is a second switch, also off. It never installs an update that asks for a permission it did not have or a wider one, an update with a warning, or one that is by a different author; those wait for you in the list.
- **Update all…** shows what each update changes and lets the person choose.

A check asks the library for its one `index.json` file, the same request the browser makes for the library, and compares version numbers **on the person's device**. **Nothing about them or their packs is sent**: no pack id, no list of what they have, no counter, no identifier. There is no telemetry. The only request the library receives is a request for a public file, like any website.

The usage counts a few people may switch on in *Pack usage counts* are a separate, opt-in feature and are not part of update checks.

## Updates travel with the account

Installed packs, their permission decisions and their extra data sync with the account and are encrypted with it, so a pack updated on one device is updated on the others. Events are not replayed: a task a pack created exists once because the *task* is synced.
