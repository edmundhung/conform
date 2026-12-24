---
'@conform-to/dom': patch
---

`parse`, `parseWithZod`, `parseWithValibot` and `parseWithYup` now throw a `ParseError` with `code: 'INVALID_INTENT'` for a malformed intent, so `isParseError` can tell it apart from other errors. A malformed form state is now left out instead of throwing.
