# Phase 11: the dashboard, and the console folded into it

Phase 11 gives the people who run tables one signed-in dashboard on kith.town,
built on `/api/v1` (phase 10), and retires the organiser console
(`/console`, `public/console/`, and the `/api/*` routes behind its gate). The
plan is [Kith for power GMs](https://claude.ai/artifact/4d1rstRsEW9QXZA8A9h2ZS);
this file is how the work is cut.

## Rules

- Every dashboard read and write is a `/v1` route, gated by `canAct` on its own
  row's circle, asked afresh each time. Anybody else gets 404, as on every
  other read. The console's gate was `HOME_CIRCLE`'s organiser; the dashboard
  has none of its own.
- A campaign's GMs may run that campaign (`canAct` with its `campaignId`).
  What touches the circle's server or its other tables stays with whoever runs
  the circle: a campaign's Discord channel, role and voice channel, its
  `staging` flag, the circle's settings, its door and its games.
- A dashboard route calls the domain function the console called, never a
  second copy of it, so the audit log and the projection hold whoever calls.
- Site copy (the front page, the games hub) is code, `src/site-copy.ts`, and
  changes by pull request. The words people write about their own tables,
  circles and games are edited in the dashboard.

## Done

| Step | What landed |
| --- | --- |
| 1 | The kit's parts for the dashboard. |
| 2 | Game days retired. |
| 3 | EmDash's words imported into D1's `words`; kith-cms retired (#115, #116). |
| 4 | The Inbox API, the dashboard's frame, the Inbox page and the Agenda's list and month (#126, #129). |
| 5 | Tables, and each table's Table Page tab (#134). |
| 8 | Site copy moved into code (#134). |
| – | The Circle page and its picker: whoever runs a circle names its organisers (#135). |
| – | A circle run only through its server's role is listed for its runner, and an organiser Kith stores shows at once (#136). |
| c1–c6 | A table's Campaign, Roster, Record and Session tabs; Make a table and a circle's games; a circle's Settings, Changes and Sign-ups. |
| c7a | The site's last writes (a table's visibility, links and pages, a forming poll, a game's catalog entry) move from `/api` to `/v1`. |
| s1 | A test circle (`circles.staging`): everything made in it is a test, its tests may post in its own scheduling channel, and it is chosen before anything is scheduled. `PUT /circles/{id}/staging`, and a switch on the circle's Settings. |
| 6a | Private surveys: a table's Surveys tab sends one to its players' Inboxes and DMs; each answers their own; only whoever runs the table reads the answers. |
| 7 | Per-table reminders: a Reminders tab sets the day-of hour (or the circle's), turns player DMs on (day-of post, date poll, recap), and shows the public calendar feed (`/ics/table/<id>.ics`, no location). Players opt out on Profile (`/me/dms`). |
| 8a | People: everybody at the tables you run (`/me/people`), with their tables, attendance, last out, DMs and characters, on the dashboard's People page. |
| 8b | Account: Profile moves into the dashboard as `/account` (`/profile` redirects), with Download my data (`/me/data`, site only). |
| 10a | A circle's public page, `/c/<slug>`: the tables of it you may see, a count of the others, each opening to its own page; linked from the dashboard's Circle page. |
| 10b | The front page a stranger sees says what Kith is and starts a circle (sign in, then add the bot); the slideshow of Kith's own games stays at `/slideshow`. |
| c7b | The console is retired: `/console` redirects to `/inbox`, the `/api/*` organiser routes and `public/console/` are gone, and its tests run against `/v1`. The calendar feeds moved to Profile; a table's Record carries how its sessions moved and confirmed; a turned-away answer names the places kept. |
| s2 | A door request per person and circle: a sign-up in another circle's game waits at that circle's server, its own organisers and admin answer it, and its listing carries its own invite. The funnel stays the first circle's. |

## The console, folded in

| Slice | What lands |
| --- | --- |
| `p11/c1-campaign` | A table's **Campaign** tab: its plan (state and where it can go, cadence, numbers, what is coming up), its settings form and its lifecycle buttons. `GET /campaigns/{id}/plan`, `PATCH /campaigns/{id}`, `POST /campaigns/{id}/transition`. A game must be its circle's. |
| `p11/c2-roster` | A table's **Roster** tab: who is on it, as GM or player, with their character. `PUT` and `DELETE /campaigns/{id}/members/{userId}`. |
| `p11/c3-record` | A table's **Record** tab: what it has played, who keeps missing, its open polls and their auto-resolve switch. |
| `p11/c4-new` | **Make a table** from the Tables page, in a circle you run, and each circle's **Games** catalogue. `POST /circles/{id}/campaigns` makes a campaign in that circle, not `HOME_CIRCLE`'s. |
| `p11/c5-circle` | The Circle page gains its **Settings**, its **Changes** (the audit log, that circle's rows) and its **Sign-ups** (the funnel and the door). |
| `p11/c6-sessions` | A session's own actions from the Agenda: open a date poll, lock it, call it off, or say a played one never happened. |

## Known, for later

- `GET /v1/circles/{id}` answers 404 to a real holder of the circle's role
  when the Discord lookup takes over three seconds. A 503 they can retry would
  be truer (from #136's review).
- The `/console` slash command keeps its name (renaming a command is a
  re-registration everybody notices); it signs you in to the site.
- The door answers only a pending request (`PUT /door/{id}`). The console let
  an organiser overturn an answer; the dashboard doesn't, yet.
