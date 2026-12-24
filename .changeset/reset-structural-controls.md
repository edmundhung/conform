---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Keep structural controls synchronized with their default payload during native form resets. Canceled resets are now ignored, and resets stopped before reaching the document are still observed.
