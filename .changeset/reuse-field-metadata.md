---
'@conform-to/react': patch
---

Reuse field metadata when reading the same field multiple times from a future API fieldset. `extendFieldMetadata` now runs once per accessed field in that fieldset.
