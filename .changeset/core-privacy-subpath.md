---
'@kithtown/core': minor
'kithtown': minor
'create-kithtown': patch
---

The privacy pieces have their own entry, `@kithtown/core/privacy` (`kithtown/core/privacy`), so a site's browser code that imports `kithAccountSettings` keeps it in that page's chunk instead of the chunk every page shares. `kithtown` now carries core's subpaths under `kithtown/core/<name>`. The root still exports them too.
