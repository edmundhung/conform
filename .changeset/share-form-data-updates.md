---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Share a single form read across future `useFormData` subscribers for each notification and skip intermediate reads when `useForm` updates multiple fields. Selectors should treat their inputs as read-only.

Reset the selection when changing the form ID, ref object, or file mode. Report input and form listener errors separately so they don't block other subscribers or hide a failed form update.
