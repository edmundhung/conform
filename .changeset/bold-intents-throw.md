---
'@conform-to/react': minor
---

`resolveSubmission` now throws a `ParseError` with `code: 'INVALID_INTENT'` for an invalid form intent, such as one whose type isn't registered or whose arguments are malformed, instead of returning `intent: undefined`. Use `isParseError` to respond with a 400, as with the other errors from `parseSubmission`.
