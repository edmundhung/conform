---
'@conform-to/react': patch
---

Fixed `useForm` from `@conform-to/react/future` losing a new `lastResult` or `key` when React interrupts the render that applies it, for example when a transition from `useActionState` is interrupted by another state update. The server errors, values or reset from that result, or the new default values for that key, now show up.
