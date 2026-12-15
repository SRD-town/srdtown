---
'@srdtown/kith': minor
---

API tokens: `GET`/`POST /me/tokens` and `DELETE /me/tokens/{id}` (kith.town only), with `ApiToken`, `ApiTokens` and `MadeToken`. `api.kith.town/v1` takes them as `Authorization: Bearer`; `kithClient({ baseUrl: 'https://api.kith.town/v1', headers: { authorization: 'Bearer …' } })` calls it.
