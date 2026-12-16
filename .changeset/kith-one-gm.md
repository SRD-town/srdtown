---
'@kithtown/client': minor
---

Kith has two roles, GM and player. A circle is run by its GM (its owner) and a table by its GMs. New `GET /circles/{id}/people` answers the circle's GM and everybody at its tables (`CirclePeople`). `GET /circles/{id}/organisers` is deprecated: it still answers its old shape, with no organisers and its people as candidates; its `PUT` and `DELETE` are deprecated and always answer 409.
