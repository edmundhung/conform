---
'@conform-to/zod': patch
'@conform-to/valibot': patch
---

Fixed the `required` constraint of optional unions and intersections, e.g. `z.union([z.string(), z.number()]).optional()`. They were marked as required, so native validation rejected an empty field that the schema accepts.
