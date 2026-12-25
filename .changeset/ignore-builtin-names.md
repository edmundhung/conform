---
'@conform-to/dom': patch
'@conform-to/zod': patch
'@conform-to/valibot': patch
'@conform-to/yup': patch
'@conform-to/react': patch
---

Fixed field names that match a built-in JavaScript property, like `toString` or `items.map`. `parseSubmission` no longer reads the built-in value, and a named key on a list is now left out instead of hiding the list's methods. A number after a dot, like `items.0`, is a key too, so it no longer reads or sets a list item; use `items[0]` instead. `setPathValue` now throws for such a key, so an intent that would set one throws in the browser and fails with `INVALID_INTENT` when resolved on the server. `formatIssues`, `formatResult`, `parseWithZod`, `parseWithValibot` and `parseWithYup` no longer throw for errors at such names. They still throw for an error at `__proto__`, which can't be a field name, now with a clear message. An intent with a `__proto__` key in its arguments now fails with `INVALID_INTENT` when resolved on the server.
