---
'@conform-to/dom': patch
'@conform-to/react': patch
---

Fixed errors not showing on list items when a Standard Schema library reports array indexes as strings, like Yup does. `formatIssues` now accepts the submitted value as a second argument to tell these indexes apart from object keys made of digits.
