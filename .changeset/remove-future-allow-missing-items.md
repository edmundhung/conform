---
'@conform-to/dom': minor
'@conform-to/react': minor
---

The `allowMissingItems` option, added as a deprecated workaround in [v1.21.5](https://github.com/edmundhung/conform/releases/tag/v1.21.5), is now removed from `parseSubmission()`, `isDirty()`, `getFieldValue()`, `useForm()` and `resolveSubmission()` in the future exports. A list that is missing an item now always throws a `ParseError` there. `parseWithZod()`, `parseWithValibot()` and `parseWithYup()` still accept the option.
