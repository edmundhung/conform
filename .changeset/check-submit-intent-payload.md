---
'@conform-to/react': patch
---

The built-in `submit` intent now only accepts a string payload, as its type says. Any other value makes the intent invalid, so `resolveSubmission` throws a `ParseError` instead of returning it.
