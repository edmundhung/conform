# coerceStructure

> The `coerceStructure` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954) The yup future APIs require yup 1.x.

Enhances a schema to convert form string values to their typed equivalents without running validation. Useful for reading current form values as typed data. To customize the coercion behavior, use [`configureCoercion`](./configureCoercion.md).

```ts
import { coerceStructure } from '@conform-to/yup/future';

const structuralSchema = coerceStructure(schema);
```

Unlike [`coerceFormValue`](./coerceFormValue.md), this function:

- **Skips validation**: tests like `min()`, `max()`, `matches()`, `email()`, `test()`, etc. are ignored
- **Skips defaults**: values set with `default()` are not applied
- **Skips transforms**: `transform()` and built-in transforms like `trim()` are not applied
- **Preserves empty strings**: they are not stripped to `undefined`

The type check, `required()` / `defined()` and `oneOf()` still apply. Type coercion still applies: strings are converted to numbers, booleans and dates based on the schema type. If conversion fails, a type-appropriate sentinel value is returned (e.g. `NaN` for number, `false` for boolean, `Invalid Date` for date). A missing list becomes an empty list.

## Parameters

### `schema`

The yup schema to use for structural coercion. The original schema is not modified.

## Example

```ts
import { coerceStructure, coerceFormValue } from '@conform-to/yup/future';
import {
  parseSubmission,
  useForm,
  useFormData,
} from '@conform-to/react/future';
import * as yup from 'yup';

const schema = yup.object({
  name: yup.string().required(),
  age: yup.number().required().min(0).max(120),
  subscribe: yup.boolean().required(),
});

function Example() {
  const { form, fields } = useForm(coerceFormValue(schema), {
    // ...
  });

  // Read typed form values without validation
  const value = useFormData(form.id, (formData) => {
    const submission = parseSubmission(formData);
    return coerceStructure(schema).cast(submission.payload, { assert: false });
  });

  // value.age is a number (or NaN if conversion failed)
  // value.subscribe is a boolean
  // value.name is a string (empty string preserved, not undefined)

  // ...
}
```
