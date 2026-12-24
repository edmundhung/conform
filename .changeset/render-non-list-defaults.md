---
'@conform-to/react': patch
---

Fixed a crash when rendering a list whose value isn't a list, e.g. `fields.tags.getFieldList()` with `?tags=x` as a `URLSearchParams` default value. The list is now rendered as empty.
