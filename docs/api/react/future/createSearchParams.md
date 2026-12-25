# createSearchParams

> The `createSearchParams` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

A utility function that creates a query string from a parsed value. To create a `FormData` instead, see [createFormData](./createFormData.md).

```ts
import { createSearchParams } from '@conform-to/react/future';

const search = createSearchParams(value, serialize);
```

## Parameters

### `value: Record<string, unknown>`

The value to convert. Nested fields are named with the same convention as Conform, e.g. `parent.child`. An array repeats its name for each item, e.g. `ids=1&ids=2`, unless it contains objects or arrays, which need the index to tell the items apart, e.g. `items[0].title`.

### `serialize?: (value, ctx) => string | undefined`

A function to customize how each value is serialized. It is called with every property and array item, including objects and arrays. If it returns `undefined`, the properties of a plain object or the items of an array are serialized instead, and anything else is skipped.

- `ctx.name` is the path of the value, e.g. `items[0].title` or `ids[0]`.
- `ctx.defaultSerialize(value)` lets you delegate values you are not customizing to the default serializer.

If not provided, a default serializer is used that behaves as follows:

- string:
  - Returned as-is, or `undefined` if it is empty
- boolean:
  - true → 'true'
  - false → 'false'
- number / bigint:
  - Converted to string using `.toString()`
- Date:
  - Converted to an ISO string (e.g. `2026-01-01T12:00:00.000Z`)
- anything else, including `null`, `undefined` and files:
  - Returned as `undefined`

## Returns

The query string with the leading `?`, or an empty string if there is nothing to include. You can append it to a URL directly.

## Example

### Build a URL from a value

```ts
createSearchParams({ name: 'John', age: 30 }); // '?name=John&age=30'
createSearchParams({ ids: [1, 2] }); // '?ids=1&ids=2'
createSearchParams({ name: '', age: null }); // ''

await fetch(`https://api.example.com/users${createSearchParams(filters)}`);
```

### Customize the serialization

```ts
const search = createSearchParams(filters, (value, { defaultSerialize }) => {
  // Send only the date without the time
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return defaultSerialize(value);
});
```

## Tips

### Lists with skipped items

If a list contains objects or arrays, an item that adds no entry is skipped without renumbering the items after it. For example, `{ sort: [{ key: '' }, { key: 'name' }] }` only includes `sort[1].key`. [parseSubmission](./parseSubmission.md) rejects a list that is missing an item, so if you are going to parse the result with Conform, remove these items first or use `serialize` to include them as an empty string.
