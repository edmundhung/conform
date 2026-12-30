---
'@conform-to/valibot': patch
---

Fixed the constraints of Valibot fields wrapped in `nullable`, `undefinedable`, `nonOptional`, `nonNullable` or `nonNullish`, e.g. `v.nullable(v.pipe(v.string(), v.minLength(2)))`. Everything except `required` was left out, including the constraints of the fields inside a wrapped object, and an `undefinedable` field was marked as required.
