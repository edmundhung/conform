# createFormData

> The `createFormData` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

A utility function that creates a `FormData` from a parsed value. Use it to send a validated value to an API that expects multipart form data. To create a query string instead, see [createSearchParams](./createSearchParams.md).

```ts
import { createFormData } from '@conform-to/react/future';

const formData = createFormData(value, serialize);
```

## Parameters

### `value: Record<string, unknown>`

The value to convert. Nested fields are named with the same convention as Conform, i.e. `parent.child` for objects and `items[0]` for arrays. Empty objects and arrays add no entries.

### `serialize?: (value, ctx) => string | Blob | undefined`

A function to customize how each value is serialized. It is called with every property and array item, including objects and arrays. If it returns `undefined`, the properties of a plain object or the items of an array are serialized instead, and anything else is skipped.

- `ctx.name` is the path of the value, e.g. `items[0].title`.
- `ctx.defaultSerialize(value)` lets you delegate values you are not customizing to the default serializer.

If not provided, a default serializer is used that behaves as follows:

- string / File / Blob:
  - Returned as-is
- boolean:
  - true → 'true'
  - false → 'false'
- number / bigint:
  - Converted to string using `.toString()`
- Date:
  - Converted to an ISO string (e.g. `2026-01-01T12:00:00.000Z`)
- anything else, including `null` and `undefined`:
  - Returned as `undefined`

## Returns

A new `FormData` object.

## Example

### Send a validated value to an API

```ts
import {
  createFormData,
  parseSubmission,
  report,
} from '@conform-to/react/future';
import { coerceFormValue } from '@conform-to/zod/v4/future';
import { z } from 'zod';

const schema = coerceFormValue(
  z.object({
    title: z.string(),
    includeInCv: z.boolean().default(false),
    file: z.file(),
  }),
);

export async function action({ request }) {
  const submission = parseSubmission(await request.formData());
  const result = schema.safeParse(submission.payload);

  if (!result.success) {
    return report(submission, { error: { issues: result.error.issues } });
  }

  // `includeInCv` is sent as `true` or `false` instead of `on`
  await fetch('https://api.example.com/documents', {
    method: 'POST',
    body: createFormData(result.data),
  });
}
```

### Customize the serialization

```ts
const formData = createFormData(value, (value, { name, defaultSerialize }) => {
  // Send the list as JSON in a single entry
  if (name === 'tags') {
    return JSON.stringify(value);
  }

  // Send null as an empty string instead of skipping it
  if (value === null) {
    return '';
  }

  return defaultSerialize(value);
});
```

## Tips

### Not meant for default values

The default serializer is designed for APIs, not form controls. For example, a checkbox is submitted as `on`, but `true` is serialized as `true` here. If you want to initialize a form with a value, pass it to the `defaultValue` option of [useForm](./useForm.md) as it is.

### Lists with skipped items

An item that adds no entry, such as `null` or an empty object, is skipped without renumbering the items after it. For example, `{ tags: ['a', null, 'b'] }` is sent as `tags[0]` and `tags[2]`. [parseSubmission](./parseSubmission.md) rejects a list that is missing an item, so if you are going to parse the result with Conform, remove these items first or use `serialize` to send them as an empty string.
