---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Share a single form read across future `useFormData` subscribers for each notification and skip intermediate reads when `useForm` updates multiple fields. Selectors should treat their inputs as read-only.

Reset the selection when switching forms or file modes. A throwing field listener no longer prevents form notifications, and a failed subscriber read no longer interrupts a completed form update.
