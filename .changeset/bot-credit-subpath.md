---
'@kithtown/bot': minor
'kithtown': minor
---

`@kithtown/bot/credit` (and `kithtown/bot/credit`): the bot footer and credits (`botFooter`, `sourceField`, `ROLLS_BY_RANDSUM`, `JRVS_WORKS`, the deprecated `familyCredit` and `CreditOptions`) on their own, with no import of `@randsum/discord`. A site's web code, or a workerd test, can build a card's footer without loading Discord's builders, which fail to load in workerd.
