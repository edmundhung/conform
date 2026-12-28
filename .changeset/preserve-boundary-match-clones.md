---
'@conform-to/react': patch
---

Fixed `PreserveBoundary` not restoring a checkbox or radio without a `value` attribute when it mounts again. The checked value was also dropped from the form. It also no longer throws when the boundary name, a field name or a value contains a double quote, and it restores values faster when the form holds many preserved fields, such as in a long virtualized list.
