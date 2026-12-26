---
'@conform-to/dom': patch
---

`parseSubmission` now rejects a name with empty brackets before its end, like `tasks[].title`, with an `INVALID_NAME` error. Such a name never held a value, but it was still listed in `fields`. With `ignoreInvalidFields`, it's left out.
