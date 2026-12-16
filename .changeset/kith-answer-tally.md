---
'@kithtown/worker': patch
---

`answerKithSession`: when Kith takes the answer but the table can't be read back, the table it returns moves the tally to match the new answer as well as `myIntent`.
