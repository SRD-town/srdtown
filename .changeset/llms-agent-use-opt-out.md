---
'@kithtown/api': minor
'@kithtown/astro': minor
'kithtown': minor
---

`llms: { text, pages, agentUse: false }` leaves the kit's "Agent use" section out of `/llms.txt`, for a site outside the game-site family that invites agents in (RANDSUM's docs). Game sites keep the rule. `llmsTxt(doc, { agentUse: false })` is the same in `@kithtown/api`.
