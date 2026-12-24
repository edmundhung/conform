# isSchema

> The yup future APIs require yup 1.x.

A type guard to check if a value is a yup schema.

```tsx
import { isSchema } from '@conform-to/yup/future';

if (isSchema(value)) {
  // value is a yup schema
}
```

## Parameters

### `value`

The value to check.

## Returns

Returns `true` if the value is a yup schema, `false` otherwise.

## Example

Use `isSchema` to restrict what schema types your forms accept. This narrows down the types for the `validateSchema` option:

```tsx
import { configureForms } from '@conform-to/react/future';
import { isSchema } from '@conform-to/yup/future';

const { useForm } = configureForms({
  isSchema,
  validateSchema(schema, payload) {
    // schema is now typed as a yup schema
  },
});
```

See [formatResult](./formatResult.md#validating-yup-schemas-with-configureforms) for a complete `validateSchema` example.
