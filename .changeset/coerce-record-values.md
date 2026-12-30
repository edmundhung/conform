---
'@conform-to/zod': patch
'@conform-to/valibot': patch
---

Fixed form values not being coerced for the values of a record, e.g. `z.record(z.string(), z.number())`, or of an object with a `.catchall()` schema. Submitting a number, boolean, date or bigint there always failed with a type error.

`coerceStructure` from `@conform-to/zod/v4/future` now also keeps the values of a `.catchall()` schema, and skips the refinements of objects and records, as the Zod v3 version already does.
