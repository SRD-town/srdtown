---
'@kithtown/worker': minor
---

Sign-in answers `GET /auth/export-account/`: the account's data as one JSON download (`AccountExport`), its sign-in (no session or secret) plus whatever the site's new `exportAccount(who)` answers, by section. It is served only where the site sets `exportAccount`, and only to its own pages. It is `removeAccount`'s counterpart, so a site offers export and delete from the same kit routes.
