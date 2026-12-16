---
'@kithtown/api': minor
'@kithtown/astro': minor
'kithtown': minor
---

Every `/llms.txt` the kit writes now ends with an "Agent use" section (`AGENT_USE`): a site may be read by agents but not operated by them; signing in, submitting forms and changing anything are for a person to do by hand. `llmsTxt` and `kithtown/astro`'s `llms` (hand-kept text included) always add it, last; `agentUseSection()` gives its text.
