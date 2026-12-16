---
'@kithtown/worker': minor
---

`@kithtown/worker/kith`: the half of a game site's Kith link that is the same on every site. `kithSiteAnswer` answers Kith's calls to a site's `KithSite` entrypoint, `provisionInput` and `adoptInput` check what Kith sends, and `siteGateway`, `kithTableOf`, `linkKithTable`, `answerKithSession`, `syncKithSeat` and `pressKithStop` reach Kith's gateway as a signed-in player, refusing with `KithRefusal` codes each site words its own way.
