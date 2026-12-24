---
'@conform-to/dom': patch
'@conform-to/zod': patch
'@conform-to/valibot': patch
---

Fixed field names that match a built-in JavaScript property, like `toString` or `items.map`. `parseSubmission` no longer reads the built-in value, and a named key now replaces a list with an object, as it already does for a string, instead of hiding the list's methods. `formatIssues` and `formatResult` no longer throw for errors at such names.
