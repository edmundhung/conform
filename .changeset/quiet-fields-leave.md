---
'@conform-to/dom': patch
---

Fixed the page reloading with the stable `useForm` hook when a field with `shouldValidate` or `shouldRevalidate` set to `onBlur` loses focus while React updates the DOM. In Chrome this happens when the focused field is removed or moved, for example when a dialog is closed with the Escape key. A plain `<form>` without `form.onSubmit` is no longer submitted to the server on blur.
