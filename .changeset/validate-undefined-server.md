---
'@conform-to/react': minor
---

`onValidate` in the future `useForm` hook now leaves the validation to the server when it returns `undefined`, with or without a schema. Without a schema, returning `undefined` used to mean the form had no errors. If your handler returns nothing when there are no errors, return the `error` object or `null` instead:

```ts
onValidate({ payload, error }) {
  if (!payload.email) {
    error.fieldErrors.email = ['Email is required'];
  }

  return error;
}
```
