# Kith's words

Every word people write about their own tables on kith.town (a game's name,
tagline, pitch and art, characters, knowledge pages and links) is kept in
D1's `words` table, and every file those words name is kept in the R2 bucket
`kith-emdash-media`, bound to the Worker as `MEDIA` and served at
`/media/<key>`.

They used to be written in EmDash (kith-cms, admin.kith.town). EmDash was
retired in phase 11: its published entries were imported into `words` on
12 December 2026, and the bucket it wrote to is Kith's now. Its code is gone
from this repo.

## The shape

One row per entry: its `collection` (`games`, `characters`, `pages`,
`links`), its `slug`, its circle, its `position` in the
collection, and its fields in `data`, kept as EmDash shaped them, so
`src/cms/content.ts` reads them as it always did. Media fields still name
EmDash's paths (`/_emdash/api/media/file/<key>`); `mediaUrl` turns them into
`/media/<key>`.

| `words` (words)                                  | The rest of D1 (state)                             |
| ------------------------------------------------ | -------------------------------------------------- |
| Games: name, category, system, tagline, summary, pitch, hero, cover, sound | Campaigns as things that are scheduled: cadence, quorum, capacity, Discord channel and role |
| Characters: name, sheet link, game, player       | Rosters: who is on a table, and as what role        |
| Knowledge pages and links, with who may see them | Sessions, attendance, signups, polls               |
|                                                  | Users, feeds, settings, the audit log, jobs        |

The rule of thumb: if a rule reads it (attendance, quorum, who sees a table),
it is a state table. If a person writes it about their table, it is `words`.

**The site's own copy is neither.** The front page's and the games hub's
words are code, in `src/site-copy.ts` (served at `/api/v1/copy` and imported
by the site), and the code of conduct is in `web/src/pages/Rules.tsx`. A
change to them is a pull request. They were `sections` entries imported from
EmDash until 13 December 2026, when they moved into the code word for word;
the old `sections` rows are still in D1, and nothing reads them.

**A table's words are written in the dashboard.** A new campaign gets its D1
row when it is created, and no `words` entry: its page shows D1's name and
its own pages until somebody saves its Table Page tab.

**A character belongs to a game and a player.** `game` is the game's slug and
`player` is the player's Discord username or user id. A player can write
their own character on the game's home base; that is kept on their roster row
(`campaign_members.character_*`) and wins over a `words` entry for the same
player (`src/hub/characters.ts`).

**Where Kith reads it** (`src/cms/`): a campaign's tagline, pitch, hero,
sound, system and logo (`src/hub/listings.ts`); a game's summary and cover
(`src/hub/catalog.ts`); characters and sheet links on rosters
(`src/hub/home-base.ts`); a campaign's pages and links (`src/hub/knowledge.ts`);
media at `/media/<key>`. A campaign's pages and links kept in the older
`pages` and `links` tables are listed after the ones in `words`. A session's
episode name stays on the session row (`sessions.title`).
Reads are cached for 30 seconds per isolate (`CMS_TTL_MS`), so a change made
in D1 by hand shows within that.

## Editing

A table's page (its tagline, the game it plays, its pitch, image, crest and
sound) is edited in the dashboard's Table Page tab, `/tables/<id>`, by whoever
may act on the campaign (`canAct`: its GMs and whoever runs its circle). It
writes the `games` entry whose slug is the campaign's id
(`src/cms/game-words.ts`): the pitch as Markdown (an imported entry's Portable
Text is read as Markdown), and each file as `/media/<key>` or an https link.
Migration 0034 moved D1's older columns
(`campaigns.tagline`, `pitch`, `hero_url`, `sound_url`) into each campaign's
entry wherever the entry said nothing itself, and a campaign with a readable
entry is read from it alone; the columns stay in D1, unread, for recovery. A
campaign with no entry still reads them until its first save, which writes
its entry whole from what was showing. An entry under a
campaign's id is the campaign's, and never a catalog game's card or art; one
marked `category: "board_game"` stays the game's, and the tab refuses to
write over it. Uploads go to the `MEDIA` bucket
under a fresh key, through `POST /api/v1/campaigns/<id>/media`. Every save is
in the audit log as `campaign.words`. Once a table has a readable entry, a save sets
only the fields it changes, so two people saving different fields at once
both stand (its first save writes the entry whole).
Uploads are audited as `campaign.media`. Other
isolates show it within the 30-second cache. An upload that is never saved, or
an image replaced later, stays in the bucket: keys are never reused, and
nothing sweeps them yet.

Characters, imported knowledge pages and links have no editor yet; an urgent
fix to one is an UPDATE on `words` (keep `data`'s shape).

## Taking down kith-cms

The code is gone, but the kith-cms Worker, its D1 (`kith-emdash`), its KV
(`kith-cms-sessions`) and admin.kith.town (a hostname on the Access app that
guards admin.alxjrvs.com) are still in the Cloudflare account until someone
deletes them by hand. Anything saved there no longer reaches the site. Keep
the `kith-emdash-media` bucket: it is Kith's `MEDIA`. The Kith Worker's
`CMS_TOKEN` secret can go too.

## Recovery

`bunx wrangler d1 time-travel restore orrey --timestamp <ISO time>` rewinds
D1, words included, to any minute in the last 30 days. R2 is not covered by
that: files in `kith-emdash-media` are never overwritten (each upload had a
fresh key), so keep the bucket.
