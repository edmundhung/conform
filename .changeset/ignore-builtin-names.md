---
'@conform-to/dom': patch
'@conform-to/zod': patch
'@conform-to/valibot': patch
'@conform-to/yup': patch
'@conform-to/react': patch
---

Fixed fields named like a built-in JavaScript property, such as `toString` or `valueOf`:

- `parseSubmission` and the form state from `useForm` no longer read the built-in value, e.g. as the field's errors or a list's keys.
- `formatIssues`, `formatResult`, `parseWithZod`, `parseWithValibot` and `parseWithYup` no longer throw for errors at these fields.

A named key on a list, like `items.map`, is no longer set, as it would hide the list's methods:

- Parsing a submission leaves the field out.
- `setPathValue` throws, so an intent that sets one throws in the browser and fails with `INVALID_INTENT` on the server.
- A number after a dot is a key too, so `items.0` no longer reads or sets a list item. Use `items[0]` instead.

An intent with a `__proto__` key in its arguments now fails with `INVALID_INTENT` on the server.
