---
'@kithtown/bot': minor
---

`@kithtown/bot/relay`: a site posting into its table's bound Discord channel through its own bot. The bot's end is `createRelay({ token, design, routes })`, a fetch handler for its relay entrypoint that posts the stop sign, the GM's alert and the table's events in the bot's own design (plus any game route, such as a roll card), pinging nobody and answering every failure in words. The site's end is `relayClient(binding)` with `stop`, `alert`, `events` and `post`. The wire (paths, requests, `RelayPostResult`, the alert and events caps with `alertText` and `eventLines`) is shared, and the module loads no Discord library.
