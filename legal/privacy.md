# Privacy policy

**Last updated:** 7 December 2026 · **Applies to:** the OpenTick Packs website and library (version {{version}})

## 1. In short

- This website sets **no cookies**, runs **no analytics**, shows **no advertising** and loads **nothing from other websites**.
- It stores a few **small preferences on your device** (the colours, the animated background, low-resource mode, whether the three steps are hidden) and nothing else, except a sign-in session if you choose to sign in.
- You **never need an account** to browse, search, read or download. **Signing in is optional** (only for rating packs and for seeing which packs you already have), and it uses **no password and no e-mail address** (section 5).
- OpenTick contacts the library **only when you press a button** that needs it, and sends **nothing about you or your data**, unless you turn on one of the optional features in section 5.
- Pack update checks in OpenTick are **off by default**, and send **nothing** when you turn them on.
- The optional features that use the library's service (download and install numbers, ratings, sign-in, problem reports) are described in section 5. Opening a page is never counted.

## 2. Who is responsible

OpenTick Packs is a free, open-source project maintained by JebbyCodes. The website is a static site published through GitHub Pages from the repository [JebbyCodes/OpenTick-Packs](https://github.com/JebbyCodes/OpenTick-Packs). The one thing that is not static is the optional library service described in section 5 (a small Cloudflare Worker and database, run by the maintainer): without it the website works the same, and with it you can choose to sign in. The way to reach the maintainer is a [GitHub issue](https://github.com/JebbyCodes/OpenTick-Packs/issues) or, for anything private, GitHub's private security reporting described on the [Security](../SECURITY.md) page.

## 3. What happens when you visit the website

**Your browser asks for pages and files.** Like every website, it requests the page, its style sheet and scripts, `index.json` (the list of packs and bundles) and, when you open a pack, that pack's file. All of these come from this same website.

**The host sees the request.** The site is hosted by GitHub Pages (GitHub, Inc.). GitHub, as the host, receives technical information that every web request carries, such as your IP address and browser type, and handles it under [GitHub's privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). The maintainer does not receive or see these logs.

**What the page does on your device.**

| Where | What | Why |
| --- | --- | --- |
| `localStorage`, key `opentick-packs-bg` | `on` or `off` | Remembers whether you turned the animated background off. It stays on your device, is never sent anywhere, and you can delete it in your browser's site settings. |
| `localStorage`, key `opentick-packs-theme` | `light` or `dark` | Remembers the colours you chose with the button in the footer. With no choice the device decides, and nothing is stored. Never sent anywhere. |
| `localStorage`, key `opentick-packs-low` | `1` | Remembers low-resource mode (add `?low` to an address, or use the button in the footer). Never sent anywhere. |
| `localStorage`, key `opentick-packs-hide-steps` | `1` | Remembers that you pressed *I know what I'm doing* to hide the three steps. Never sent anywhere. |
| `sessionStorage`, or `localStorage` if you ticked *Keep me signed in on this browser*, key `opentick-packs-session` | a random sign-in token | Only after you sign in (section 5). It is sent to the library service as a request header and nowhere else, and is deleted when you sign out or delete your account. |
| Clipboard | A pack's code | Only when you press *Copy code*, and only to write to the clipboard. The page never reads it. |

**What the page does not do.** It does not use cookies, fingerprinting, tracking pixels, analytics, advertising networks, fonts or scripts from a third party, or any sign-in that you did not start. A content-security policy built into every page stops it loading scripts, styles, images or fonts from anywhere else. The only outside connection the page may make is to the library service, and only when one has been set up (section 5). Signing in is something you start yourself; the page never signs you in on its own.

**Links.** Some links go to other websites (GitHub, the OpenTick web app). *Open in OpenTick (web app)* sends you to the OpenTick web app with the pack's code in the address so the app can look it up. *Open with app* asks your browser to open the OpenTick app on your device with the pack's code (a link starting `opentick://`); nothing is sent to any server by that, and the app only fills in the code. The app stores your data on your device, not on a server. Those sites have their own policies. The pages ask your browser not to send a referrer.

## 4. What happens in OpenTick

OpenTick's own policy is [here](https://github.com/JebbyCodes/OpenTick/blob/main/docs/privacy-policy.md). About the library in particular:

- OpenTick contacts the library **only when you press** *Pack library*, *Browse*, *Add by code* or *Check now* (or open a link that carries a pack's code), and the request is for a public file (`index.json`, a pack or a bundle). It does not send your tasks, notes, packs, name, a device identifier or a list of what you have.
- **Update checks are off by default.** If you turn them on, OpenTick asks for the one public `index.json` about once a day and compares version numbers on your device. Nothing about you or your packs is sent.
- Everything fetched goes through the same checks as a file from your disk, and must match the size and SHA-256 the index lists.

## 5. Optional features of the library service

The library can have a small **service** next to it (a Cloudflare Worker with a database, run by the maintainer; its address is published in `index.json`). Everything in this section is optional. While no service is set up the website shows no numbers, no ratings, no sign-in and no report button, and OpenTick sends nothing. The full description, which this section summarises, is [The library service](../docs/service.md), and the code is in the repository's [`usage` folder](https://github.com/JebbyCodes/OpenTick-Packs/tree/main/usage).

**What a request carries.** Like any request, yours carries your IP address and browser type, which the host (Cloudflare) sees. **The service never stores your IP address or your browser type.** Where it needs to count "one visitor once a day" or limit abuse, it stores a one-way hash made with a secret salt, of the address and the day, which is deleted after two days. Requests from the website carry no cookie and no referrer.

**Download numbers.** When you press *Download the file* on the website, the page also asks the service to add one to that pack's download count (once per visitor per day). Nothing but the pack's id is involved. The file itself always comes from this website.

**Install and usage numbers (OpenTick, off unless you turn it on).** If you turn on **Pack usage counts** in OpenTick, then, once per pack per device, when a pack that came from the library is added (an install) and the first time you really use it (a use), OpenTick sends **the pack's id, its version and a random code made for that pack on that device**, and nothing else: no entry, note, task, name, account, user or device identifier. The random code is deleted from your device as soon as the count is confirmed, and turning the setting off throws away what was waiting to be sent. A pack added from a file is never counted.

**Signing in (optional).** To rate a pack, or to have the website mark the packs you already have, you can sign in by **pairing a device**: the website shows a short code, and you confirm it in OpenTick, which shows you who is asking and what will be sent before it does anything. OpenTick then makes a key on your device (it cannot be read back out of OpenTick, is not part of your data and is never synced), and proves to the service that it holds it. There is no password and no e-mail address, and **your sync account, passphrase and encryption keys are never involved and never leave your device**. The service then keeps: a random account id, the name you chose (it may be blank), one entry per linked device (a label made of the device name and the OpenTick version, the public half of the key, the dates), and your reviews. If you also turn on **Share installed packs** in OpenTick (off by default), it keeps the library id and version of each pack on your devices that came from the library, and nothing a pack holds or that you wrote in it. This works the same with encryption turned on, because only those ids and versions are sent. A sign-in session expires after 30 days without use. You can unlink a device (in OpenTick or on the website), sign out, or **delete your account** on the website, which removes the account, its devices, installed lists, sessions and reviews at once.

**Ratings and reviews.** A review is a number of stars and an optional comment of at most 1,000 characters, shown with the name you chose. It is **public**, shown to everyone who opens that pack. Do not write anything in it that you do not want public. Links and repeated text are held back for a person to look at, readers can report a review, and the maintainer can hide or remove one. You can edit or delete your own review at any time.

**Reports.** *Report a problem* sends the pack or bundle, its version, a category and whatever you write (and, from OpenTick, if you leave it ticked, the OpenTick version, the platform and the pack's own warnings), and never anything from your data. The service creates an **issue in this repository's public issue list on GitHub**, so what you write there is public. **A report about security is not made public:** it is kept privately for the maintainers until it is answered, and you are also pointed to GitHub's private vulnerability reporting. If GitHub cannot be reached the report is kept and sent later. Nothing that identifies you is sent to GitHub by the service.

**Keeping, and deleting.** Totals are kept for as long as the library exists. Accounts, devices, reviews and installed lists are kept until you delete them. Sessions expire. The short-lived hashes above, and a pairing in progress (10 minutes), are deleted by a nightly job. Reports about a review are kept for 180 days. Because the service is run by one person, deleting yourself is done by you, from the website, and needs no one else; for anything else, open an issue or use a private report.

**What the numbers mean.** None of them is proof of anything. Anyone can send requests of their own, and people who did not turn counting on are not counted. They are a guide.

## 6. Sharing a pack

If you send a pack or a bundle to the library, you do it through a **public GitHub pull request**. What you put in it becomes public and is published under the licence you chose: the pack's `author` name, the `homepage` link, your GitHub username on the pull request, and everything in the file. Do not put personal details of anyone, yourself included, in a pack. Automatic checks run in GitHub Actions on the file and use no personal data.

If a published pack contains personal data, report it ([Report a problem](report.md)) and it will be removed.

## 7. Your choices and rights

If you never sign in, the project keeps no personal data about you, so there is nothing to look up or delete. If you signed in, you can see what the service holds for you in the account window of the website (your name, your linked devices, the packs you shared, your reviews), change or delete any of it there, and delete the whole account. What GitHub holds is governed by GitHub's policy and your GitHub settings. If you are in a place where the law gives you rights over information about you, and some of it appears in the library (for example your name as the author of a pack), you can ask for it to be corrected or removed by opening an issue or by private report, and it will be handled promptly.

## 8. Children

The website and the library are general-purpose and are not directed at children. Reviews are written by people who sign in; please do not let children sign in or write reviews without an adult. Nothing else is collected from anyone.

## 9. Changes

If this policy changes, the new text replaces this page and the date at the top changes. Changes are visible in the repository's history and noted in the [Changelog](../CHANGELOG.md). The library's version, shown in the header and footer of every page, is {{version}}.
