# Security

A pack is **data**: sections, entries, colours, icons, buttons and field definitions. OpenTick reads it with strict checks (it keeps only what the pack format names, cuts everything to size, and refuses anything else), so a pack cannot run code. Theme CSS is cleaned before it is used: it cannot load anything from the internet, cannot reach outside its own theme, and cannot carry a script. Icons are rebuilt from a short list of drawing shapes; anything else in an SVG is dropped.

A pack cannot read or change anything you already have, unless it asks for a permission (for example to make a task from an entry, to add a button, or to add fields to every task): OpenTick shows what it asks for before the pack is added and you choose what to allow. The permission is enforced inside OpenTick, not by the pack, and what a pack does with it is written to the Activity list.

Updates are checked only if you turn that on, and a check downloads the public `index.json` and nothing else: nothing about you, your data or your packs is sent.

If you find a way for a pack to do more than that, **please do not open a public issue**. Use GitHub's private reporting ("Security" tab → "Report a vulnerability"), or email the maintainer through the address on their GitHub profile. A pack that is harmful, contains someone's personal data, or was copied without permission can be reported with the "A problem with a pack" issue form; it will be taken out quickly.
