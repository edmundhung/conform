---
'@conform-to/react': patch
---

Preserve newer client intent changes when a delayed submission result arrives through the future APIs. Results remain applicable after validation with unchanged values, while resets invalidate pending results until the next submission. File-value differences are ignored when comparing payloads and preserving server errors. Submitted data and server result formats are unchanged.
