---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Fixed a crash when rendering a list whose `URLSearchParams` default value sets another key on the list, e.g. `tasks.title` alongside `tasks[0]`. With `ignoreInvalidFields`, `parseSubmission` from `@conform-to/react/future` now leaves out such a name, as `useForm` does for a `URLSearchParams` default value.
