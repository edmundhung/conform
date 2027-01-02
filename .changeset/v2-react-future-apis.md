---
'@conform-to/react': major
---

The v1 APIs, including `useForm`, `useField`, `useFormMetadata`, `FormProvider`, `useInputControl` and the `get*Props` helpers, are removed. The APIs from `@conform-to/react/future` are now exported from `@conform-to/react`, and the `@conform-to/react/future` subpath is removed. Update the imports and any `declare module` augmentation:

```diff
- import { useForm } from '@conform-to/react/future';
+ import { useForm } from '@conform-to/react';

- declare module '@conform-to/react/future' {
+ declare module '@conform-to/react' {
```
