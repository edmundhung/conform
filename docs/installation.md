# Installation

Start with `@conform-to/react`. It includes the hooks for building your form and the helpers for handling submissions on the server.

```sh
npm install @conform-to/react
```

## React

Import `useForm` from `@conform-to/react`. Pass it a schema or write your own validation.

- **React hooks** [useForm](./api/react/future/useForm.md) [useField](./api/react/future/useField.md) [useFormMetadata](./api/react/future/useFormMetadata.md) [useFormData](./api/react/future/useFormData.md) [useControl](./api/react/future/useControl.md) [useIntent](./api/react/future/useIntent.md)
- **Components** [FormProvider](./api/react/future/FormProvider.md) [BaseControl](./api/react/future/BaseControl.md) [PreserveBoundary](./api/react/future/PreserveBoundary.md)
- **Submissions** [parseSubmission](./api/react/future/parseSubmission.md) [resolveSubmission](./api/react/future/resolveSubmission.md) [report](./api/react/future/report.md)
- **Configuration** [configureForms](./api/react/future/configureForms.md) [defineIntent](./api/react/future/defineIntent.md) [defineCustomState](./api/react/future/defineCustomState.md) [shape](./api/react/future/configureForms.md)
- **Utilities** [getFieldValue](./api/react/future/getFieldValue.md) [isDirty](./api/react/future/isDirty.md) [memoize](./api/react/future/memoize.md)

## Zod

Add `@conform-to/zod` to convert form values like `"42"` into numbers before validation or derive HTML attributes like `required` from your schema.

```sh
npm install @conform-to/zod zod
```

Import from `@conform-to/zod/v4` for Zod 4 or `@conform-to/zod/v3` for Zod 3.

- **Conversion** [coerceFormValue](./api/zod/future/coerceFormValue.md) [coerceStructure](./api/zod/future/coerceStructure.md) [configureCoercion](./api/zod/future/configureCoercion.md)
- **Validation** [formatResult](./api/zod/future/formatResult.md) [getConstraints](./api/zod/future/getConstraints.md) [isSchema](./api/zod/future/isSchema.md)

## Valibot

Add `@conform-to/valibot` to convert form values, extract HTML attributes, or turn Valibot issues into field errors.

```sh
npm install @conform-to/valibot valibot
```

- **Conversion** [coerceFormValue](./api/valibot/future/coerceFormValue.md) [coerceStructure](./api/valibot/future/coerceStructure.md) [configureCoercion](./api/valibot/future/configureCoercion.md)
- **Validation** [formatResult](./api/valibot/future/formatResult.md) [getConstraints](./api/valibot/future/getConstraints.md) [isSchema](./api/valibot/future/isSchema.md)

## DOM

`@conform-to/dom` provides the low-level form and submission helpers used by `@conform-to/react`. The React package already includes it, so you don’t need to install it separately.

<details>
<summary>Helpers in @conform-to/dom</summary>

**Form data:** `getFormData`, `getFieldValue`, `isDirty`, `normalize`, `defaultSerialize`, `deepEqual`, `isPlainObject`.

**Field paths:** `parsePath`, `formatPath`, `appendPath`, `getRelativePath`, `getPathValue`, `setPathValue`.

**Submissions and errors:** `parseSubmission`, `report`, `normalizeFormError`, `formatIssues`, `DEFAULT_INTENT_NAME`.

**Form controls:** `isFieldElement`, `isGlobalInstance`, `updateField`, `createFileList`, `createGlobalFormsObserver`, `dispatchInternalUpdateEvent`, `focus`, `change`, `blur`, `serializeHtmlPattern`.

**Submit buttons:** `getFormAction`, `getFormEncType`, `getFormMethod`, `requestSubmit`, `requestIntent`.

</details>
