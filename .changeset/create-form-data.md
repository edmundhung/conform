---
'@conform-to/dom': minor
'@conform-to/react': minor
---

Added the future `createFormData` and `createSearchParams` helpers, which turn a parsed value back into a `FormData` (with file support) or a query string. Booleans are sent as `true` / `false` and dates as ISO strings by default, and both helpers accept a `serialize` function to customize this.
