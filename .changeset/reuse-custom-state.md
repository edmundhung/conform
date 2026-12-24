---
'@conform-to/react': patch
---

Avoid unnecessary re-renders in the future `useForm` API when validation leaves form state unchanged, including forms with no custom state. Custom state handlers should return a new object or array when its contents change.
