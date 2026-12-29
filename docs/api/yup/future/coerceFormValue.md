# coerceFormValue

> The `coerceFormValue` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954) The yup future APIs require yup 1.x.

A helper that enhances the schema with extra preprocessing steps to strip empty values and coerce form values to the expected type. To customize the coercion behavior, use [`configureCoercion`](./configureCoercion.md).

```ts
import { coerceFormValue } from '@conform-to/yup/future';

const enhancedSchema = coerceFormValue(schema);
```

The following rules are applied by default, before yup's own casting:

1. If the value is an empty string / file, pass `undefined` to the schema
2. If the schema is `yup.number()`, cast the value with the `Number` constructor
3. If the schema is `yup.boolean()`, treat the value as `true` if it equals `on` (browser default `value` of a checkbox / radio button)
4. If the schema is `yup.date()`, cast the value with the `Date` constructor. Timezone-less datetime strings (e.g. `2026-01-01T12:00:00.000`) are normalized to UTC by appending `Z` before parsing.
5. If the schema is `yup.array()`, wrap a single value in a list. A missing or empty value becomes an empty list unless the schema has a `default()`.

Values that can't be converted are left to yup, so yup still casts `'true'` and `'false'` to booleans, for example.

## Parameters

### `schema`

The yup schema to be enhanced. The original schema is not modified.

## Example

```ts
import { coerceFormValue } from '@conform-to/yup/future';
import { useForm } from '@conform-to/react/future';
import * as yup from 'yup';

const schema = coerceFormValue(
  yup.object({
    ref: yup.string().required(),
    date: yup.date().required(),
    amount: yup.number().required(),
    confirm: yup.boolean(),
  }),
);

function Example() {
  const { form, fields } = useForm(schema, {
    // ...
  });

  // ...
}
```

## Tips

### Default values

`coerceFormValue` will always strip empty values to `undefined`. If you need a default value, use `default()` to define a fallback value that will be returned instead.

```ts
const schema = yup.object({
  foo: yup.string(), // string | undefined
  bar: yup.string().default(''), // string
  baz: yup.string().nullable().default(null), // string | null
});
```

### Lists

Since a missing list becomes an empty list, `required()` doesn't fail for lists without items. Use `min(1)` to require at least one item.

```ts
const schema = yup.object({
  tags: yup.array(yup.string().required()).min(1, 'Select at least one tag'),
});
```

### Conditions and lazy schemas

Schemas picked by `when()` conditions and `yup.lazy()` are coerced as well, including a new schema returned by a condition.

### Strict schemas

Schemas marked with `strict()` skip yup's casting, so their values are not coerced either.
