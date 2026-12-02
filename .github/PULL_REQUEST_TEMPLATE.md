<!-- Thank you for sharing a pack! One pull request = one pack or bundle (or one update to it). -->

## The pack

- **Name:**
- **What it is for** (one sentence):
- [ ] New pack
- [ ] Update to an existing pack (I raised `version`)

## Before you send it

- [ ] The file is `packs/<id>.json` (or `bundles/<id>.json`), and `<id>` is its `id` (lower-case words joined by hyphens)
- [ ] It was exported from OpenTick (Settings → Sections & packs → Export), or follows the [pack documentation](https://github.com/JebbyCodes/OpenTick-Packs/blob/main/docs/README.md)
- [ ] It has an author, a description, a version like `1.0.0`, a licence from the list in CONTRIBUTING.md, and a few `tags`
- [ ] It contains **no personal data** (names, emails, phone numbers, addresses) and nothing I do not have the right to share
- [ ] I have only changed files inside `packs/` and `bundles/` (and, for an icon pack, the SVG files in `sources/<id>/` and the `packs/<id>.json` that `npm run icons` makes from them)
- [ ] Every permission it asks for is used, optional and explained in plain words (or it asks for none)

The automatic checks will comment here with your pack's **code** (what people type into OpenTick) and how it affects OpenTick's speed.
If a check fails, the comment says what to change: push the fix to this branch and the checks run again.
