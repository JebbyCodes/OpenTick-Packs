# The library service

The library website is a set of plain files. Everything on the website that needs to **remember something** (how often a pack was downloaded or installed, the ratings people gave, who is signed in,
the issue reports) is done by one small service that runs next to it: a Cloudflare Worker and one D1 database, in [`usage/`](https://github.com/JebbyCodes/OpenTick-Packs/tree/main/usage). It is **optional**. Without it the website shows no numbers, no ratings, no
sign-in and no report button, and everything else works as before. Browsing, searching, reading a pack and downloading it never need an account.

This page says exactly what the service does, what it keeps and what it cannot know. The same text, shorter, is in the [privacy policy](../legal/privacy.md).

## What it does

| | | needs an account? |
| --- | --- | --- |
| **Download counter** | The *Download* button on a pack or bundle goes through the service, which adds one to the pack's number and passes you on to the file. | no |
| **Install counter** | OpenTick, **if the person turned on “Pack usage counts”**, says that a pack from the library was added. A button on the website is never counted as an install. | no |
| **Ratings and comments** | One to five stars and an optional comment, one per person per pack or bundle. | yes |
| **Sign-in** | By **pairing a device** (below). No password, no e-mail address. | – |
| **Installed packs** | If you turn it on in OpenTick, the website can show which library packs are already on your devices. | yes |
| **Report a problem** | Creates an issue in this repository's issue list. A *security* report is never made public. | no |

Opening a page is **not** counted, logged or remembered. The website has no analytics, no cookies and no third-party scripts, and neither does the service.

## Signing in by pairing a device

There is no password and no sign-in through your sync provider: your sync account (WebDAV, S3, Git, a folder or a cloud) is private to OpenTick and the website cannot check it, and it should not. What
the website knows about you is a **key that was made on your device**.

1. On the website, *Sign in* shows a short code (`ABCD-EFGH`, valid for 10 minutes, usable once) and an *Open in OpenTick* link.
2. OpenTick shows who is asking (the website's address) and what it will receive, and waits for you to say yes. Only then does it make a key pair: the private key is created with the "cannot be exported" flag, so OpenTick itself cannot read it back, is not part of your data and is never synced or included in a backup. OpenTick proves that it holds the key by signing the code, and the website learns the public half.
3. The website's page, which has been waiting, receives a session token. It is kept for the visit (or on this browser only if you ask for that) and expires after 30 days without use.

What the service keeps for an account: a random id, the name you chose (it can be blank), one row per linked device (a label such as "My laptop (OpenTick 0.10.1)", the public key, the dates), your reviews and, if you
switched it on, the names and versions of the library packs on each device. Not: an e-mail address, a password, your sync login, your passphrase or any key that decrypts anything, your tasks, notes or other data, a pack
that came from a file, or an address. A session token is kept only as a SHA-256 hash.

Everything that OpenTick sends after pairing is **signed with the device key** (`Authorization: OTDevice …`, over the method, the address with its query, the time, a one-time number and a hash of the body), is refused
if the clock is more than five minutes off, and is refused if the one-time number has been used before. A stolen copy of a request cannot be replayed, and a changed copy does not verify.

*Unlinking* in OpenTick deletes the key and tells the service. *Delete my account* on the website deletes the account, its devices, installed lists, sessions and reviews at once.

### Why this works with encrypted sync

Pairing and the installed list do not use your synced data at all. When *Share installed packs* is on, OpenTick reads the packs **that came from the library** (their library id and version, nothing the pack holds and nothing
you wrote in it) and sends that list. With encryption turned on nothing is decrypted for this beyond what OpenTick already has open on your device, and nothing but the list leaves it.

## What it keeps

The full list of tables is [`usage/schema.sql`](https://github.com/JebbyCodes/OpenTick-Packs/blob/main/usage/schema.sql); a test checks that no table has a column for an address, a user agent, an e-mail address, a password or a token.

| kept | for how long |
| --- | --- |
| totals: downloads, installs and uses per pack | always |
| a SHA-256 of *(secret salt, day, pack, visitor)* so one visitor counts once a day | deleted by the nightly job once it is two days old |
| a SHA-256 of *(salt, day, kind of request, visitor)* for the rate limits | deleted by the nightly job once it is two days old |
| a SHA-256 of a report's pack, category and text, so the same report is not sent twice | two days |
| a report about a review, with a hash standing in for the reader so one reader counts once | 180 days |
| the hash of an install token (so a retry is not counted twice) | `PRUNE_DAYS` (60 by default) |
| accounts, devices (public keys), reviews, installed lists | until you delete them |
| session hashes | until they expire (30 days without use) |
| a pairing in progress | 10 minutes |
| issue reports waiting to be sent (when GitHub could not be reached), and *security* reports | until sent or answered |

The "visitor" is a hash of the address and the day made with a secret salt (`SESSION_PEPPER`) that is only in the Worker's settings. **The address itself is never written anywhere, and neither is the browser's name.** If
the salt is missing the service refuses to run the parts that need it rather than hash without it. As on any website, the host (Cloudflare) sees the requests it serves; the service does not read or keep what it sees.

## What the numbers mean (and do not)

- **Downloads** are *people who pressed download*, once per visitor per day. Someone who fetches the file by other means is not counted. It is not "users".
- **Installs** are *devices that said so*, and only devices whose owner turned counting on, so the real number is higher. A pack added from a file is not counted.
- **Uses** are the older count (the first real use after adding a pack from the library), also opt-in.
- Nothing is verified. Anyone can send requests of their own, and the service limits how fast (below) but cannot tell a real person from a script. **Treat every number as a guide.**
- **Stars** are the plain average of the reviews that are showing, and the number of reviews is always shown beside it, because a pack with one review is not "5 stars" in any useful sense. The website's *Top rated* order uses a **damped** average (the average pulled towards 3.5 as if there were two more reviews, then more reviews first), so one 5-star review does not outrank fifty of 4.8. Packs are not ranked by quality, only by what people did and said.

## Reviews and moderation

A review is plain text of at most 1,000 characters; markup is removed and links are not clickable. A review that contains a link or repeated text is **held**: the writer is told, other people do not see it, it does not count in the
average, and it can be edited. Anyone can report a review (*spam*, *abuse*, *malicious*, *other*); when **three different readers** report one it is held until a person has looked. The maintainer, with the moderator's token, can set a review to
`ok`, `held` or `removed`; a writer whose review was removed cannot post that review again. A person can always delete their own review.

This is moderation by the maintainers of a small project and nothing more. Reviews are the opinions of the people who wrote them.

## Reports

*Report a problem* on a pack or bundle sends the pack, its version, a category, an optional description of up to 2,000 characters and, only if the person leaves it ticked, the OpenTick version, the platform, the pack format and
up to ten of the pack's own warnings. It never sends anything from the person's data. The service creates the issue in this repository's issue list (so the author and the maintainers see it) using a token that exists only in the Worker. **A report that is about
security is not published**: it is kept privately for the maintainers, and the person is also pointed to GitHub's private vulnerability reporting, which is the better route because it lets us reply to you. If GitHub cannot be reached the report is kept and sent later.
The same report is not sent twice in a day.

## Limits

Per visitor (the salted hash above) unless it says otherwise. These slow abuse down; they do not stop a determined one.

| | |
| --- | --- |
| install counts | 30 a minute; at most `MAX_PER_PACK_HOUR` new installs per pack per hour, whoever sends them |
| starting a pairing / finishing one | 10 each in 10 minutes; five wrong proofs end a code |
| reviews | 30 an hour |
| reports of a review | 10 an hour, and 2,000 a day for everybody together |
| issue reports | 5 an hour, and 300 a day for everybody together |

A request that is refused for any of these gets `429` and a `retry-after`. A problem inside the service is answered with a plain "try again later" and nothing else: an error from the database can contain things that must not be shown.

## Cross-site use (CORS)

The public numbers (`/v1/stats`, `/v1/ratings`, downloads) can be read from anywhere. Anything that uses a session can be read **only** by the websites listed in `SITE_ORIGINS`. The session is sent as a header and never as a cookie, so another website cannot make a browser send it by itself.

## Running it

See [`usage/README.md`](https://github.com/JebbyCodes/OpenTick-Packs/blob/main/usage/README.md) for the steps. You need a Cloudflare account (the free plan is enough) and three secrets, which are never written in this repository:

| secret | what it is |
| --- | --- |
| `SESSION_PEPPER` | a long random string, at least 16 characters; the salt for the hashes |
| `MOD_TOKEN` | a long random string; lets you list held reviews and private reports, and set a review's status |
| `GITHUB_TOKEN` | a fine-grained token for this one repository with only *Issues: read and write* |

and these settings in `wrangler.toml`: `INDEX_URL` (the published `index.json`, which is the list of what can be counted, rated and reported), `SITE_ORIGINS`, `GITHUB_REPO`, `MAX_PER_PACK_HOUR` and `PRUNE_DAYS`. The library's own
`index.json` carries the service's address (`"service"`, and `"usage"` for apps from before 0.10.1); OpenTick and the website read it from there.

Moderating:

```sh
curl -H "Authorization: Bearer $MOD_TOKEN" https://<service>/v1/admin/reports            # held and reported reviews
curl -H "Authorization: Bearer $MOD_TOKEN" "https://<service>/v1/admin/reports?private=1"  # security reports
curl -X POST -H "Authorization: Bearer $MOD_TOKEN" -H "Content-Type: application/json" \
     -d '{"status":"removed"}' https://<service>/v1/admin/reviews/<id>                     # ok | held | removed
```

## The protocol

For people writing their own client. All bodies are JSON and every answer carries `"format": 1` where it describes data. An unknown `format` should be ignored.

| | |
| --- | --- |
| `GET /v1/download/{pack\|bundle}/{id}` | count, then `302` to the file |
| `POST /v1/install` `{pack, version, token}` | `204`; `token` is 32 hex characters made for that pack on that device |
| `GET /v1/stats` | `{packs: {id: {downloads, installs, uses}}, bundles: {…}}` |
| `GET /v1/ratings` | `{packs: {id: {average, count}}, bundles: {…}}` |
| `GET /v1/reviews/{kind}/{id}[?cursor=]` | `{average, count, reviews: [{rid, stars, comment, name, at, mine?}], next}` |
| `PUT /v1/reviews/{kind}/{id}` `{stars, comment?}` · `DELETE` | session; create, edit, delete your own |
| `POST /v1/reports` | report a review |
| `POST /v1/issues` | report a problem with a pack or bundle |
| `POST /v1/pair/start` · `GET /v1/pair/status` · `POST /v1/pair/complete` | pairing (above) |
| `GET /v1/me` · `PATCH /v1/me` · `DELETE /v1/me` | session; the account |
| `POST /v1/session/logout` · `DELETE /v1/devices/{id}` | session |
| `PUT /v1/me/installed` · `DELETE /v1/me/installed` · `DELETE /v1/device/self` | **device-signed** |

A device signature is ECDSA P-256 with SHA-256 over `METHOD \n path-and-query \n unix-seconds \n nonce \n hex(sha256(body))`, sent as `Authorization: OTDevice <device>.<unix-seconds>.<nonce>.<signature>`.
