---
'@conform-to/dom': minor
'@conform-to/react': minor
---

The `allowMissingItems` option, added as a deprecated workaround in [v1.21.5](https://github.com/edmundhung/conform/releases/tag/v1.21.5), is now removed from `parseSubmission()`, `isDirty()`, `getFieldValue()`, `useForm()` and `resolveSubmission()` in the future exports. They now handle a list that is missing an item as they did when the option wasn't set. `parseWithZod()`, `parseWithValibot()` and `parseWithYup()` still accept the option.
