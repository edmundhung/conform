---
'@conform-to/react': patch
---

Fix `DefaultValue<Shape>` to expose `undefined` when `Shape` is a generic type parameter, so wrappers work with `exactOptionalPropertyTypes`.
