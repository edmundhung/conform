---
'@conform-to/dom': patch
'@conform-to/zod': patch
'@conform-to/valibot': patch
---

Fixed field names that match a built-in JavaScript property, like `toString` or `items.map`. `parseSubmission` no longer reads the built-in value, and a named key on a list is now left out instead of hiding the list's methods. `formatIssues` and `formatResult` no longer throw for errors at such names. They still throw for an error at `__proto__`, which can't be a field name, now with a clear message.
