# Accessibility

**Last updated:** 1 December 2026

OpenTick Packs should be usable by everyone, on any device, with a keyboard, a screen reader, a phone or a large print setting. This page says what has been done, what has not, and how to tell us.

## What the website does

- **Keyboard.** Everything works without a mouse: a skip link at the top jumps to the content, every control is a real button or link, and keyboard focus is always visible.
- **Structure.** Pages have one main heading, headings in order, landmarks (header, navigation, main, footer), and lists and tables where the content is a list or a table. The pack window is a proper dialog with a title; *Escape* closes it and focus returns to where it was.
- **Screen readers.** Pack cards say their name and code and what they do when pressed. Changes such as the number of results are announced politely.
- **Colour and contrast.** The site follows your device's light or dark setting. The animated background is **limited so that text keeps its contrast** whatever the colours: the strongest it may be is worked out from the page's own colours, so that body text stays at 4.5:1 or better and quiet text at 3:1, even where shapes overlap.
- **Motion.** If your device asks for reduced motion, the background is completely still. It is also paused while the page is hidden, and you can turn it off with the *Animated background* button in the footer; the choice is remembered on your device.
- **Zoom and small screens.** The layout reflows from a wide desktop to a narrow phone with no sideways scrolling, and text can be enlarged to 200% without losing content.
- **Plain language.** Pages and error messages are written in everyday words.
- **No traps.** There are no time limits, no flashing content, no sounds that start by themselves and no pop-ups.

## About the packs

How a pack looks inside OpenTick depends on the pack and on your theme. The library helps:

- Its automatic checks refuse a theme whose text is hard to read (below 3:1 on the background, the sidebar or the accent) and recommend 4.5:1.
- The library includes **High contrast** themes whose text reaches **7:1** on every surface, with a thick keyboard-focus outline and underlined links. Every quick button a pack adds has a name that screen readers read, and can be given its own keyboard shortcut.
- A pack's look is mixed into your theme's colours instead of replacing them, so contrast stays right.

## How far this goes

The goal is to meet the [Web Content Accessibility Guidelines](https://www.w3.org/TR/WCAG22/) (WCAG) 2.2, level AA. The site is checked by the library's own automated tests (keyboard use, focus, phone-sized screens, reduced motion, the pack window), but **it has not been audited by an outside specialist or tested with every screen reader**, so we do not claim a formal conformance level. Things we know can be better:

- The drawings of an icon set are shown as pictures with the icon's name as a tooltip; they are decorative and are not read out one by one.
- Some pack previews show a mini-version of a theme that is a picture of its colours, not a working screen.
- Pages written by pack authors are shown as text, but we cannot check the wording of every pack for plain language.

## Tell us

If something on the website is hard or impossible for you to use, please open a [GitHub issue](https://github.com/JebbyCodes/OpenTick-Packs/issues) and say what you tried, which page, and what device or assistive technology you used. We will answer in the issue and fix it. If you cannot use GitHub, use any contact route on the maintainer's GitHub profile.

OpenTick, the app itself, has its own accessibility settings (larger text, high contrast, reduced motion, dyslexia-friendly font and more) in *Settings → Accessibility*.
