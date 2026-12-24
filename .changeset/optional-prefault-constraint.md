---
'@conform-to/zod': patch
---

Fixed the `required` constraint of Zod v4 fields with `.prefault()`. `getZodConstraint` and `getConstraints` marked them as required, so native validation rejected an empty field that the schema accepts. They are now optional, like fields with `.default()`.
