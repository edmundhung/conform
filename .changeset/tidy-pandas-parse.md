---
'@conform-to/dom': patch
---

Throw a `ParseError` with code `INVALID_INTENT` or `INVALID_STATE` when the `__intent__` or `__state__` field is malformed, so `isParseError` can tell bad input apart from other errors.
