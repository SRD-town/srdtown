---
'@kithtown/astro': minor
---

The service worker takes `config.appShell`: one page in `shell` that boots every app in `apps`. An app's addresses then come from the network with no time limit and, offline, get this build's copy of that page, never a copy kept from a visit.
