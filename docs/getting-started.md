# Getting started

The quickest way to make a pack is to let OpenTick write the first draft.

## 1. Build it in OpenTick

- **A section:** *Settings → Sections & packs → New section*. Add the fields you want, set the view, sort and grouping, and add two or three example entries.
- **A theme:** *Settings → Appearance → Custom themes*. Start from a built-in theme, change the colours, and use the sliders and switches if you want options.
- **Quick buttons:** *Settings → Quick buttons*.
- **Panels, a drawing kit, and a theme's font, sounds or layout (format 6):** OpenTick does not write these for you yet. Start from [example-panels.json](examples/example-panels.json), [example-drawing.json](examples/example-drawing.json) or [example-theme.json](examples/example-theme.json), add what you need to your exported file in a text editor, and add the pack in OpenTick to see it at once.

## 2. Export it

*Settings → Sections & packs → Export as a pack*. Choose what to include, give it a name, an author and a licence, and save the file. You get a `.json` file you can open in any text editor. The export always uses the lowest format number that holds what is in it.

## 3. Fill in the top of the file

| Key | What to put |
| --- | --- |
| `id` | Lower-case words joined by hyphens, 40 characters at most: `study-planner`. It is the file's name, and your pack's code is worked out from it, so it never changes. |
| `name` | What people see: "Study planner". |
| `version` | `1.0.0`. Raise it every time you change the pack. |
| `author` | Your name or username. |
| `description` | One sentence on what it is for. |
| `license` | One of `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `MIT`, `Apache-2.0`, `ISC`, `Unlicense`. |
| `requires` | `{ "app": "0.10.0" }` if you use something that arrived in that version, so older apps can warn. Use `"0.11.0"` for [format 6](format-6.md). |
| `tags` | One to six lower-case topics: `["study", "school"]`. The library uses them for search. |

## 4. Give things stable keys

Add a `key` to each section, each field and each starter entry. They are what an update uses to match your new version to what people already have, so choose them once and keep them. Lower-case words and hyphens are best: `"key": "pages-read"`.

## 5. Try it

In OpenTick choose *Settings → Sections & packs → Add a pack…* and pick your file. The preview lists everything the pack adds and anything OpenTick had to leave out, with a plain-language reason. **Fix every warning**: the library's checks require none. Then add it, look at it in a light, a dark and a Glass theme (the library's [screenshots](screenshots.md) show all three), and try it on a phone-sized window.

## 6. Check it the way the library will

```sh
git clone https://github.com/JebbyCodes/OpenTick.git ../OpenTick
npm install && npx playwright install chromium   # only the speed check needs the browser
npm run check                                     # the rules, for every pack and bundle
node scripts/perf.mjs --packs your-pack-id         # the speed and error check, for one pack
npm run serve                                     # the website, at http://localhost:8080
```

`npm run check` runs OpenTick's own reader on your file, so it accepts exactly what the app accepts. It also shows the **code** your pack will have.

## 7. Send it

Open a pull request with one file, `packs/your-id.json`. [Publishing](publishing.md) explains what the checks and the review look at. The GitHub website is enough: you do not need Git.
