---
'@kithtown/worker': minor
---

Sign-in can keep its accounts and sessions in tables of the site's naming (`AuthConfig.tables`, a last `tables` argument on each store call, `seedAccountsIn` for tests, and `SharesTable.accounts`), for a database that already has a `sessions` or `accounts` of its own. `SIGN_IN_SQL` and `TEST_SIGN_IN_SQL` still name the default tables: a site that renames them writes its own migration.
