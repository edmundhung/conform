---
'@conform-to/react': patch
---

Fixed the future `useForm` hook calling `onSubmit` before the `pending` result of a staged validation settled, and again once it passed. When the immediate `result` has no errors, the form now waits for `pending` before submitting, as it already does when `onValidate` returns a promise.
