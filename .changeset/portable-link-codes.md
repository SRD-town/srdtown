---
'@kithtown/core': minor
---

Link codes: one way to carry a value whole in a link. `encodeLinkCode` / `decodeLinkCode` (plain base64url JSON, synchronous, as Vellum's `?c=` always was) and `packLinkCode` / `unpackLinkCode` (deflated, as scoundrel.town's share fragments were; `unpackLinkCode` reads both forms). `streamCharacter` and `vellumUrl` build the link that opens a sheet's Daggerheart character in Vellum.
