---
'@srdtown/worker': minor
---

`wranglerProblems` takes `{ traces: true }` to also require `observability.traces`, so a slow request can be followed. Without it the result is unchanged.
