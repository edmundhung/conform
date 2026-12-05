---
'@conform-to/dom': patch
---

Fix intent buttons losing previous changes with React form actions. React resets the form after an action completes, and Conform treated that reset as a reset to the default value before applying the submission result, so a second insert or remove intent was applied to the default value instead of the current value.
