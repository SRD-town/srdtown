---
'@kithtown/gates': minor
---

Built-in checks: `migrations` (D1 migrations only append), `file-size` (a line limit with files held at their size) and `test-layout` (tests in `__tests__/`, one test script). A site sets their options under `builtins` in its gates config and runs each as `kithtown-gates check <name>`.
