---
'@conform-to/dom': minor
'@conform-to/react': minor
---

`parseSubmission` from `@conform-to/react/future` now throws a `ParseError` with `code: 'INVALID_NAME'` for a name that sets a key other than an index on a list, e.g. `tasks.title` alongside `tasks[0]`. It used to set the key on the list, which could hide a list method like `map`. With `ignoreInvalidFields`, the name is still left out.
