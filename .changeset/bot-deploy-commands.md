---
'@srdtown/bot': minor
---

`deployCommands` and `deployCommandsFromEnv`: the one `commands:register` every site's deploy runs. One PUT of the whole set of Discord JSON, globally, signed in with a bot token or the OAuth client; `--guild` registers on one server, `--clear-guild` empties that server's own set after a global register, and `--clear` removes the global set.
