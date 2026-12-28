---
'@conform-to/zod': minor
'@conform-to/valibot': minor
---

The `includeValue` option from the future `formatResult()` API, deprecated in [v1.21.0](https://github.com/edmundhung/conform/releases/tag/v1.21.0), is now removed. `formatResult()` now always returns both `error` and `value`. If you only need the error, replace `formatResult(result)` with `formatResult(result).error`.
