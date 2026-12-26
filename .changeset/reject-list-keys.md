---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Fixed a crash when rendering a list whose `URLSearchParams` default value sets another key on the list, e.g. `tasks.title` alongside `tasks[0]`. `parseSubmission` from `@conform-to/react/future` now treats such a name as invalid: it throws a `ParseError` with `code: 'INVALID_NAME'`, or leaves the field out with `ignoreInvalidFields`.
