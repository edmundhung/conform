---
'@conform-to/dom': patch
'@conform-to/zod': patch
'@conform-to/valibot': patch
'@conform-to/yup': patch
'@conform-to/react': patch
---

Fixed fields named like a built-in JavaScript property, such as `toString` or `valueOf`:

- `parseSubmission` and `useForm` from `@conform-to/react/future` no longer read the built-in value, e.g. as the field's errors or a list's keys.
- `formatIssues`, `formatResult`, `parseWithZod`, `parseWithValibot` and `parseWithYup` no longer throw for errors at these fields.

An intent with a `__proto__` key in its arguments now fails with `INVALID_INTENT` on the server.
