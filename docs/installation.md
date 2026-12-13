# Installation

Start with `@conform-to/react`. It includes the hooks for building your form and the helpers for handling submissions on the server.

```sh
npm install @conform-to/react
```

## React

To try the upcoming v2 APIs, import from `@conform-to/react/future`. Pass a schema to `useForm` or write your own validation. Using `@conform-to/react` directly? See the [v1 reference](#v1-reference).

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

Import from `@conform-to/zod/v4/future` for Zod 4 or `@conform-to/zod/v3/future` for Zod 3.

- **Conversion** [coerceFormValue](./api/zod/future/coerceFormValue.md) [coerceStructure](./api/zod/future/coerceStructure.md) [configureCoercion](./api/zod/future/configureCoercion.md)
- **Validation** [formatResult](./api/zod/future/formatResult.md) [getConstraints](./api/zod/future/getConstraints.md) [isSchema](./api/zod/future/isSchema.md)

## Valibot

Add `@conform-to/valibot` to convert form values, extract HTML attributes, or turn Valibot issues into field errors. Import the helpers from `@conform-to/valibot/future`.

```sh
npm install @conform-to/valibot valibot
```

- **Conversion** [coerceFormValue](./api/valibot/future/coerceFormValue.md) [coerceStructure](./api/valibot/future/coerceStructure.md) [configureCoercion](./api/valibot/future/configureCoercion.md)
- **Validation** [formatResult](./api/valibot/future/formatResult.md) [getConstraints](./api/valibot/future/getConstraints.md) [isSchema](./api/valibot/future/isSchema.md)

## v1 reference

Use these APIs for examples like the [tutorial](./tutorial.md) that import from `@conform-to/react` directly. For Zod 3, import from `@conform-to/zod`. For Zod 4, use `@conform-to/zod/v4`.

- **React hooks** [useForm](./api/react/useForm.md) [useField](./api/react/useField.md) [useFormMetadata](./api/react/useFormMetadata.md) [useInputControl](./api/react/useInputControl.md)
- **Components** [FormProvider](./api/react/FormProvider.md) [FormStateInput](./api/react/FormStateInput.md)
- **Props** [getFormProps](./api/react/getFormProps.md) [getFieldsetProps](./api/react/getFieldsetProps.md) [getInputProps](./api/react/getInputProps.md) [getSelectProps](./api/react/getSelectProps.md) [getTextareaProps](./api/react/getTextareaProps.md) [getCollectionProps](./api/react/getCollectionProps.md)
- **Zod** [parseWithZod](./api/zod/parseWithZod.md) [unstable_coerceFormValue](./api/zod/coerceFormValue.md) [getZodConstraint](./api/zod/getZodConstraint.md) [conformZodMessage](./api/zod/conformZodMessage.md)
- **Valibot** [parseWithValibot](./api/valibot/parseWithValibot.md) [unstable_coerceFormValue](./api/valibot/coerceFormValue.md) [getValibotConstraint](./api/valibot/getValibotConstraint.md) [conformValibotMessage](./api/valibot/conformValibotMessage.md)

## Yup

For v1 projects using Yup, `@conform-to/yup` validates form data against a Yup schema and extracts HTML validation attributes.

```sh
npm install @conform-to/yup yup
```

- **Yup** [parseWithYup](./api/yup/parseWithYup.md) [getYupConstraint](./api/yup/getYupConstraint.md)

## Other packages

`@conform-to/dom` provides the low-level form and submission helpers used by `@conform-to/react`. The React package already includes it, so you don’t need to install it separately.

<details>
<summary>Helpers in @conform-to/dom/future</summary>

**Form data:** `getFormData`, `getFieldValue`, `isDirty`, `normalize`, `defaultSerialize`, `deepEqual`, `isPlainObject`.

**Field paths:** `parsePath`, `formatPath`, `appendPath`, `getRelativePath`, `getPathValue`, `setPathValue`.

**Submissions and errors:** `parseSubmission`, `report`, `normalizeFormError`, `formatIssues`, `DEFAULT_INTENT_NAME`.

**Form controls:** `isFieldElement`, `isGlobalInstance`, `updateField`, `createFileList`, `createGlobalFormsObserver`, `dispatchInternalUpdateEvent`, `focus`, `change`, `blur`, `serializeHtmlPattern`.

**Submit buttons:** `getFormAction`, `getFormEncType`, `getFormMethod`, `requestSubmit`, `requestIntent`.

</details>

[`@conform-to/validitystate`](./api/validitystate.md) is a standalone package for applying HTML validation rules on the server. It isn’t compatible with the React adapter. Its helpers are `parse`, `validate`, `defaultFormatError`, and `getError`.
