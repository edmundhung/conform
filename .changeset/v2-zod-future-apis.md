---
'@conform-to/zod': major
---

The v1 APIs, including `parseWithZod`, `getZodConstraint` and `conformZodMessage`, are removed. The future APIs are now exported from `@conform-to/zod` for Zod 4 and from `@conform-to/zod/v3` for Zod 3. `@conform-to/zod/v4` is the same as `@conform-to/zod`. The `/v3/future` and `/v4/future` subpaths are removed, and Zod 3 now needs 3.25.0 or later.

```diff
- import { coerceFormValue } from '@conform-to/zod/v4/future';
+ import { coerceFormValue } from '@conform-to/zod';

- import { coerceFormValue } from '@conform-to/zod/v3/future';
+ import { coerceFormValue } from '@conform-to/zod/v3';
```
