# Phase 14: open sign-up, as a stack

Phase 14 opens Kith to any GM (the plan:
[Kith for power GMs](https://claude.ai/artifact/4d1rstRsEW9QXZA8A9h2ZS)): anybody
signed in starts a circle and connects their own server, Kith's bot works in many
servers, its commands are global, and the site's hub lists every circle's tables.

## Decided

- **Anybody may start a circle.** `POST /circles` makes one owned by whoever asked,
  with no server yet; five each, as a guard. The Circle tab is always in the
  dashboard ("Start a circle" until you run one).
- **Connecting a server is adding the bot.** The circle's Settings sends its runner
  to Discord's bot authorization (`bot applications.commands`, the permissions in
  `BOT_PERMISSIONS`, never Administrator). Only somebody who may manage a server can
  finish it. Kith learns which server it was by exchanging the code, never from the
  callback's query, and the signed state names the circle and the person, for ten
  minutes. A server is one circle's: one already taken is refused. Sign-in stays
  `identify` alone; Kith never asks for `guilds`.
- **Global commands.** The four commands are about the person asking, so they are
  registered globally (`bun run commands:register`), in servers and in a DM with the
  bot. Registering with `DISCORD_GUILD_ID` set also clears that server's old
  guild-scoped set, so it doesn't list each command twice.
- **Roles, bounded.** `/me` no longer asks every server with a role whether somebody
  holds it: only the servers Kith has seen them act in (`circle_visits`, written on
  each interaction, to the day). `/console` in a server is how somebody new to it is
  seen.
- **The hub is every circle's.** A listing names its circle. Whether somebody runs a
  row's circle is asked of that circle (`canSee(..., circleId)`, `runsCircle`), so a
  circle's hidden and test tables show to its own runners and nobody else's, and
  only its own runners edit it from its page.

## The slices

| Slice | What lands |
| --- | --- |
| o1 | Global commands, in servers and DMs. |
| o2 | Start a circle; connect its server by adding the bot. |
| o3 | `circle_visits`: the role lookup asks only servers somebody was seen in. |
| o4 | The hub lists every circle's tables, each seen and edited by its own circle. |

## After merging

- Kith's deploy registers the commands (PR 140, `bin/deploy`): globally, and with
  `DISCORD_GUILD_ID` set it clears Kith's server's old guild set. Without that, run
  `bun run commands:register` once. Discord can take up to an hour to show global commands.
- The Discord application's OAuth2 redirects need
  `https://kith.town/console/connect/callback` added beside `/console/callback`, and
  the bot must be public (Bot, Public Bot) for other GMs to add it.

## Known, for later

- A server that removes the bot keeps its circle's `guild_id`; Kith hears no gateway
  events. A "disconnect" on Settings is the likely fix.
- `SiteSession.organiser` is still the first circle's answer, which the site's chrome
  reads.
