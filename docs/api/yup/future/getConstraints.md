# getConstraints

> The yup future APIs require yup 1.x.

A helper that returns an object containing the validation attributes for each field by introspecting the yup schema.

```tsx
import { getConstraints } from '@conform-to/yup/future';

const constraint = getConstraints(schema);
```

## Parameters

### `schema`

The value to introspect. If it's not a yup schema, the function returns `undefined`.

## Examples

### Deriving constraints from a schema

```tsx
import { getConstraints } from '@conform-to/yup/future';
import * as yup from 'yup';

const schema = yup.object({
  title: yup.string().required().min(5).max(20),
  description: yup.string().min(100).max(1000),
  password: yup
    .string()
    .required()
    .matches(/[A-Z]/, 'Must contain an uppercase letter')
    .matches(/[0-9]/, 'Must contain a number'),
  quantity: yup.number().required().min(1).max(10),
});
const constraint = getConstraints(schema);
// {
//   title: { required: true, minLength: 5, maxLength: 20 },
//   description: { required: false, minLength: 100, maxLength: 1000 },
//   password: {
//     required: true,
//     pattern: '^(?=.*(?:[A-Z]))(?=.*(?:[0-9])).*$',
//   },
//   quantity: { required: true, min: 1, max: 10 },
// }
```

### Passing constraints to useForm

Call `getConstraints` directly and pass the result to `useForm` to enable native HTML validation attributes (e.g. `required`, `minLength`, `min`, `pattern`) on your form fields:

```tsx
import { useForm } from '@conform-to/react/future';
import { getConstraints } from '@conform-to/yup/future';

const { form, fields } = useForm({
  constraint: getConstraints(schema),
});
```

### Using with configureForms

Pass `getConstraints` to `configureForms` to automatically derive constraints for all forms without repeating it in every `useForm` call:

```tsx
import { configureForms } from '@conform-to/react/future';
import { getConstraints } from '@conform-to/yup/future';

const { useForm } = configureForms({
  getConstraints,
});
```

## Tips

### Required fields

A field is `required` if it must be defined (e.g. `required()` or `defined()`) and has no `default()`. Conditions added with `when()` are not considered, so a field that is only required in some cases is not marked as `required`.

### Date bounds

A `min()` or `max()` given as a `Date` is returned as an ISO string, e.g. `2026-01-01T00:00:00.000Z`. Date inputs expect another format, e.g. `2026-01-01` for `<input type="date">`, so pass the bound as a string in that format or convert the value before using it.

### Lazy schemas

`yup.lazy()` schemas are resolved once without a value to find their constraints.

### Pattern limitations

The `pattern` generation is best-effort with the following limitations:

- **Regex flags**: The `i` (case-insensitive) flag is **not supported**. No `pattern` is generated for case-insensitive regexes or when the serialized regex is not a valid HTML `pattern` under the browser's `v` flag.
- **Backreferences**: Numbered backreferences (`\1`, `\2`, etc.) may break when multiple `matches()` tests for the same field are combined into one `pattern`. Named backreferences (`\k<name>`) are more reliable, but each regex combined into the same `pattern` must use unique group names.
