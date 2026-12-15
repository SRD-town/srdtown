---
'@kithtown/bot': minor
---

Moves to `@randsum/discord` 0.3.0: `verifyDiscordRequest` now refuses a signed request whose timestamp is more than five minutes from now (a replay), and the kit re-exports `TIMESTAMP_WINDOW_SECONDS`, `SIGNATURE_HEADER` and `TIMESTAMP_HEADER`. Sites can drop their own copies of `verify.ts`.
