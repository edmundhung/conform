---
'@conform-to/dom': patch
---

`parseSubmission` now rejects a name that can't hold a value with an `INVALID_NAME` error: one with empty brackets before its end, like `tasks[].title`, or one that is empty or starts with `[]`. Such a name was still listed in `fields`. With `ignoreInvalidFields`, it's left out.
