---
'@srdtown/kith': minor
---

The contract gains a circle's own administration: `GET /circles/{id}/settings` and `PUT /circles/{id}/settings/{key}`, `GET /circles/{id}/changes`, `GET /circles/{id}/signups`, and `GET /circles/{id}/door`, with the `CircleSetting`, `CircleChange`, `DoorEntry` and `SignupFunnel` schemas.
