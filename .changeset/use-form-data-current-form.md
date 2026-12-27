---
'@conform-to/react': patch
---

Fixed the future `useFormData` hook returning data from the previous form after the form ID, the form the ref points to, or the `acceptFiles` option changes. It now returns `fallback` when the form is missing or removed, and the selector's previous result starts over from `undefined` for a new form.
