---
'@conform-to/dom': patch
---

Fixed the focus moving to an input without a name when the form has a form error. Such inputs are now skipped when focusing the first invalid field, as the future `useForm` hook already does.
