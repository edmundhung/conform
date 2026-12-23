---
'@conform-to/zod': patch
---

Fixed form values not being coerced for the rest items of a tuple, e.g. `z.tuple([z.string()]).rest(z.number())`. Submitting a number, boolean, date or bigint there always failed with a type error.
