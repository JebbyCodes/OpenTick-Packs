# Privacy policy

**Last updated:** 1 December 2026 · **Applies to:** the OpenTick Packs website and library (version {{version}})

## 1. In short

- This website sets **no cookies**, runs **no analytics**, shows **no advertising** and loads **nothing from other websites**.
- It stores **one small preference on your device** (whether the animated background is on), and nothing else.
- OpenTick itself contacts the library **only when you press a button** that needs it, and sends **nothing about you or your data**.
- Pack update checks in OpenTick are **off by default**, and send **nothing** when you turn them on.
- The optional usage counts are **off by default** and are described in section 5.

## 2. Who is responsible

OpenTick Packs is a free, open-source project maintained by JebbyCodes. The website is a static site published through GitHub Pages from the repository [JebbyCodes/OpenTick-Packs](https://github.com/JebbyCodes/OpenTick-Packs). There is no account, no sign-in and no database of people. The way to reach the maintainer is a [GitHub issue](https://github.com/JebbyCodes/OpenTick-Packs/issues) or, for anything private, GitHub's private security reporting described on the [Security](../SECURITY.md) page.

## 3. What happens when you visit the website

**Your browser asks for pages and files.** Like every website, it requests the page, its style sheet and scripts, `index.json` (the list of packs and bundles) and, when you open a pack, that pack's file. All of these come from this same website.

**The host sees the request.** The site is hosted by GitHub Pages (GitHub, Inc.). GitHub, as the host, receives technical information that every web request carries, such as your IP address and browser type, and handles it under [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The maintainer does not receive or see these logs.

**What the page does on your device.**

| Where | What | Why |
| --- | --- | --- |
| `localStorage`, key `opentick-packs-bg` | `on` or `off` | Remembers whether you turned the animated background off. It stays on your device, is never sent anywhere, and you can delete it in your browser's site settings. |
| Clipboard | A pack's code | Only when you press *Copy code*, and only to write to the clipboard. The page never reads it. |

**What the page does not do.** It does not use cookies, fingerprinting, tracking pixels, analytics, advertising networks, fonts or scripts from a third party, or any form of sign-in. A content-security policy built into every page stops it loading scripts, styles, images or fonts from anywhere else. The only outside connection the page may make is to the usage service, and only when one has been set up (section 5).

**Links.** Some links go to other websites (GitHub, the OpenTick web app). *Open in OpenTick (web app)* sends you to the OpenTick web app with the pack's code in the address so the app can look it up. The app stores your data on your device, not on a server. Those sites have their own policies. The pages ask your browser not to send a referrer.

## 4. What happens in OpenTick

OpenTick's own policy is [here](https://github.com/JebbyCodes/OpenTick/blob/main/docs/privacy-policy.md). About the library in particular:

- OpenTick contacts the library **only when you press** *Pack library*, *Browse*, *Add by code* or *Check now* (or open a link that carries a pack's code), and the request is for a public file (`index.json`, a pack or a bundle). It does not send your tasks, notes, packs, name, a device identifier or a list of what you have.
- **Update checks are off by default.** If you turn them on, OpenTick asks for the one public `index.json` about once a day and compares version numbers on your device. Nothing about you or your packs is sent.
- Everything fetched goes through the same checks as a file from your disk, and must match the size and SHA-256 the index lists.

## 5. Optional usage counts

The website *can* show "Used N times" for a pack. That depends on a small counting service that the maintainer may or may not have set up, and on people who chose to turn on **Pack usage counts** in OpenTick. While no service is set up, the website shows no figures at all and OpenTick sends nothing.

If it is set up and you turn it on, then, once per pack per device, the first time you really use a pack that came from the library, OpenTick sends **the pack's id and a random code made for that pack on that device**, and nothing else: no entry, note, task, name, account, user or device identifier, and no version. A request like any other carries your IP address; the service does not store it. The random code is deleted from your device as soon as the count is confirmed. Turning it off throws away what was waiting to be sent. The service is described in the repository's [usage README](https://github.com/JebbyCodes/OpenTick-Packs/blob/main/usage/README.md).

When the website reads the counts, your browser makes a request to that service's address, which the library publishes in `index.json`, without cookies or a referrer.

## 6. Sharing a pack

If you send a pack or a bundle to the library, you do it through a **public GitHub pull request**. What you put in it becomes public and is published under the licence you chose: the pack's `author` name, the `homepage` link, your GitHub username on the pull request, and everything in the file. Do not put personal details of anyone, yourself included, in a pack. Automatic checks run in GitHub Actions on the file and use no personal data.

If a published pack contains personal data, report it ([Report a problem](report.md)) and it will be removed.

## 7. Your choices and rights

The project keeps no personal data about visitors, so there is nothing to look up or delete about you. What GitHub holds is governed by GitHub's policy and your GitHub settings. If you are in a place where the law gives you rights over information about you, and some of it appears in the library (for example your name as the author of a pack), you can ask for it to be corrected or removed by opening an issue or by private report, and it will be handled promptly.

## 8. Children

The website and the library are general-purpose and are not directed at children. They collect no personal data from anyone.

## 9. Changes

If this policy changes, the new text replaces this page and the date at the top changes. Changes are visible in the repository's history and noted in the [Changelog](../CHANGELOG.md). The library's version, shown in the header and footer of every page, is {{version}}.
