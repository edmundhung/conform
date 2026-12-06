---
'@conform-to/react': patch
---

Ignore stale submission results in the future APIs by comparing their submitted values with the current form when they arrive. Files and redacted fields are excluded from this check. Resets invalidate pending results until the next submission. File differences no longer clear existing server errors. Submitted data and server result formats are unchanged.
