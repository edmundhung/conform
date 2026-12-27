---
'@conform-to/react': minor
---

`schemaValue` in the future `useForm` hook's `onValidate` context is now typed as possibly `undefined`. It was already `undefined` whenever the schema validation failed, so reading a property from it threw a `TypeError` that the types did not catch:

```ts
onValidate({ schemaValue, error }) {
  if (!schemaValue) {
    return error;
  }

  // ...
}
```
