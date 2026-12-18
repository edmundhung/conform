---
'@conform-to/react': patch
---

Omit HTML constraint attributes (`required`, `minLength`, `maxLength`, `min`, `max`, `step`, `pattern`, `multiple`, `accept`) from `getInputProps` when `type` is `'hidden'`.
