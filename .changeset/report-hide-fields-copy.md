---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Fixed `report()` from the future API removing the fields listed in `hideFields` from the submission and target value passed to it. They are now hidden only in the result, so `submission.payload` still has them after the call.
