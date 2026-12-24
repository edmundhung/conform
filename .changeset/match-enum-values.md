---
'@conform-to/zod': patch
---

Fixed the `pattern` constraint of Zod v4 enums created from an object or a TypeScript enum. `getZodConstraint` and `getConstraints` used the enum keys, so native validation could reject valid values. They now use the enum values.
