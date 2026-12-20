# Screenshots

> **Early stage.** Screenshots are new in library 1.5.0 and OpenTick 0.11.0. Updates made at this stage **may introduce breaking changes**: the look names, the address format and the file layout below can still change.

Every pack and every bundle in the library has **pictures of itself in a real OpenTick**, so a person can see what they are about to add before they add it. Themes, icon sets and quick buttons have them too: a picture of a theme is the thing a person most wants to see.

**You do not make them.** The library takes them for you when the website is built, and the pictures change with the pack. There is nothing to add to your file and nothing to upload.

## What a picture shows

For each pack the library starts a fresh, empty OpenTick (nothing saved, nothing allowed onto the internet), adds the pack the way the install screen does, gives it the permissions it asks for, fills what the pack made with a few realistic **made-up** entries, and photographs the page that tells most about it:

1. the page one of the pack's [panels](panels.md) sits on (with a panel's code already turned on, because a picture of a *Turn it on* button says nothing);
2. otherwise the pack's first section;
3. otherwise a task opened to show the [extra fields](task-fields.md) the pack adds;
4. otherwise the task list (for quick buttons, icon sets and themes).

A **bundle** is photographed with all of its packs added together.

Each picture is a small JPEG, 960 by 600 pixels. Nobody's own data is ever in one: the entries are invented, and the pictures come from a throw-away browser profile.

## The looks

A pack looks different in different themes, so each pack has several pictures, one for each **look**:

| Look | Is |
| --- | --- |
| `dark` | OpenTick's own Dark theme |
| `light` | OpenTick's own Light theme |
| `glass` | OpenTick's own Glass theme |
| `theme-0` … `theme-3` | one for each of **the pack's own [themes](themes.md)** (up to four), shown with the theme's name |

A pack that is *only* a theme has only its own looks: Dark, Light and Glass of the app say nothing about it. A theme with a `base` of `glass` and the [extras of format 6](themes.md#more-than-colours-format-6) (a font, a layout, the glass numbers) is photographed with all of them, so what you see is what you get.

Because every look is photographed in a real OpenTick, **your pack's own styles are part of the picture**: if a section's [look](look.md) or a theme's CSS breaks in Glass or in Light, you will see it on the library's pages, and so will everyone else.

## How the website and OpenTick agree on which picture to show

A pack's page on the website shows the picture whose look matches **the person's own OpenTick**, with buttons under it for the other looks. To know which one is theirs, the two talk, in the simplest way there is:

- When someone presses **Open the website** (or **Open on the website**) in OpenTick's library screen, the link it opens ends in `#<code>&ot=<hello>`: for example `https://…/OpenTick-Packs/#K7QM-3XRD&ot=eyJ2IjoxLC…`.
- The `<hello>` is a small piece of text that says **two things only**: which of `dark`, `light` or `glass` their OpenTick is using, and the **name of the theme**. Nothing else: no pack, no task, no setting, no account, no address.
- It is written **after the `#`**. A browser never sends the part after a `#` to a server, so it never even reaches the library's host. The page reads it itself, checks it, uses it to choose the picture and says *"Matches your OpenTick (Quiet glass)"*, keeps it **for that tab only**, and removes it from the address bar at once so a copied link does not carry it.

Which picture comes first, in order:

1. the look the visitor **picked on the website** (the buttons under the picture);
2. the look **their OpenTick told the page**;
3. the look they picked there **last time** (one word, `dark`, `light` or `glass`, kept in the browser; nothing else about them is stored);
4. the **light or dark of their device**.

Inside **OpenTick** itself, the preview of a pack (and of a bundle) in the library shows the same pictures, with the same buttons, starting from the look OpenTick has now.

## Privacy

- **The picture is asked for when the person opens that screen**, which is the person asking. It is one small image from the library, and nothing about the person is sent with it.
- In OpenTick, *Settings → Sections & packs → **Pictures in the library*** turns it off. When it is off, **no picture is asked for** and the library works exactly as before.
- The website sets no cookies, loads nothing from anywhere else, and never sends the look it was told to anyone.
- A person who uses the website's *low-resource* mode does not get the small pictures on the cards.

## For authors

- **A good picture needs a good first page.** The library photographs the page of your first panel, or your first section, so put the section that shows the pack off best first, and give your starter entries real-looking content. (The pictures use made-up entries of their own, but your section's title, fields, icon and look decide how it reads.)
- **Check your pack in Light and Glass**, not only in the look you made it in.
- **A pack that cannot be photographed** (OpenTick refuses it, or its page errors) is listed with the reason when the site is built, and the build says so. It never stops a pack from being published; it only means that pack has no picture until it is fixed.

## For the people who run the library

Pictures are made by [`scripts/screenshots.mjs`](../scripts/screenshots.mjs), which starts a real OpenTick in a headless browser, and are **not kept in the repository**: the publish workflow builds OpenTick, runs the script and passes its output to the site build, which copies the pictures into `shots/<id>/<look>.jpg` on the site and lists them in each row of the index as `shots: [{ "id": "dark", "name": "Dark", "kind": "app" }, …]`.

```sh
export OPENTICK_DIR=/path/to/OpenTick       # a folder with OpenTick's dist/index.html
npm run shots                                # all packs and bundles into ./shots
node scripts/screenshots.mjs --packs study-planner --looks dark,glass   # a few, for a look
node scripts/screenshots.mjs --check         # fail when a pack cannot be photographed
node scripts/build-site.mjs --shots shots    # the site, with the pictures in it
```

See [Maintaining](../MAINTAINING.md) for how the release workflow runs them. The index keeps working for apps from before 0.11.0: they ignore `shots`.
