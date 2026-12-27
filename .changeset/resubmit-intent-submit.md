---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Fixed `intent.submit()` in the future `useForm` hook never submitting the form when `onValidate` returns a promise. Once the validation passed, Conform submitted again with the temporary submitter it had already removed, which threw "Submitter must be associated with the form." `requestSubmit` now adds a submitter that is no longer in the document back, hidden, for the submission and removes it again afterwards.
