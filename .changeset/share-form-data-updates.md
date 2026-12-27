---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Share a single form read across future `useFormData` subscribers for each notification and skip intermediate reads when `useForm` updates multiple fields. Selectors should treat their inputs as read-only.
