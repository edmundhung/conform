# parseSubmission

> The `parseSubmission` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

A utility function that parses `FormData` or `URLSearchParams` into a structured submission with nested payload and intent. Field names follow these conventions:

- `name` → `{ name: "value" }`
- `object.property` → `{ object: { property: "value" } }`
- `array[0]` → `{ array: ["value"] }`
- `items[]` → `{ items: ["value1", "value2"] }`

```ts
import { parseSubmission } from '@conform-to/react/future';

const submission = parseSubmission(formData, options);
```

## Parameters

### `formData: FormData | URLSearchParams`

The form data to parse, typically from:

- Request: `await request.formData()` or `new URLSearchParams(request.url)`
- Form element: `new FormData(form)`
- URL: `new URLSearchParams(searchString)`

### `options.intentName?: string`

The name of the submit button field that indicates the submission intent. Defaults to `__INTENT__`.

### `options.skipEntry?: (name: string) => boolean`

A function to exclude specific form fields from being parsed. Return `true` to skip the entry.

### `options.ignoreInvalidFields?: boolean`

Leave out fields that can't be parsed instead of throwing a [`ParseError`](#respond-with-a-400-for-invalid-form-data): fields with a malformed name or a name that sets a key other than an index on a list, e.g. `tasks.title` alongside `tasks[0]`, and lists that are missing an item or go over their `allowMissingItems` limit. Defaults to `false`.

### `options.allowMissingItems?: Record<string, number>`

> **Deprecated:** A temporary workaround for existing forms with lists that are missing an item. Not recommended. If you believe there's a legitimate use case, please [start a discussion](https://github.com/edmundhung/conform/discussions).

By default, `parseSubmission` throws a `ParseError` if a list is missing an item before its last one, e.g. form data with `tasks[0].title` and `tasks[2].title` but nothing under `tasks[1]`. Each list is checked on its own, including lists inside list items.

This option lets the lists you name skip items, as long as each has at most the given number of items, counting the missing ones. Lists that aren't missing an item aren't limited.

```ts
const submission = parseSubmission(formData, {
  allowMissingItems: {
    // `tasks` can skip items, as long as it has at most 10 items
    tasks: 10,
    // The `tags` list of every task can skip items too, with at most 5 each
    'tasks[].tags': 5,
  },
});
```

Pass the same option to `useForm` and `resolveSubmission`, and to `isDirty` or `getFieldValue` if you use them.

## Returns

A `Submission` object containing:

### `payload: Record<string, unknown>`

The parsed form values structured as nested objects and arrays based on field naming conventions.

### `fields: string[]`

List of field names that were present in the form data.

### `intent: string | null`

The submission intent (button value) if an intent button was found, otherwise `null`.

## Example

### React Router Action function

```tsx
export async function action({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const submission = parseSubmission(formData);

  // validate and process submission...
}

// You can also do this with clientAction
export async function clientAction({ request }: Route.ActionArgs) {
  const formData = await request.formData();
  const submission = parseSubmission(formData);

  // validate and process submission...
}
```

### Next.js Server Action function

```tsx
export async function createUser(prevState: unknown, formData: FormData) {
  'use server';

  const submission = parseSubmission(formData);

  // validate and save user...
}
```

### Client-side live value subscription

```tsx
function MyForm() {
  const formRef = useRef<HTMLFormElement>(null);

  // Subscribe to live form data changes
  const payload = useFormData(formRef, (formData) =>
    formData ? parseSubmission(formData).payload : null,
  );

  return (
    <form ref={formRef}>
      <input name="user.name" />
      <input name="user.email" />

      {/* Show live parsed data */}
      <pre>{JSON.stringify(payload, null, 2)}</pre>
    </form>
  );
}
```

## Tips

### Respond with a 400 for invalid form data

`parseSubmission` throws a `ParseError` if the form data can't be parsed. Use `isParseError` to respond with a 400 instead of a 500, and its `code` to tell the cases apart:

- `INVALID_NAME`: a field name is malformed, e.g. `tasks[`, or sets a key other than an index on a list, e.g. `tasks.title` alongside `tasks[0]`.
- `MISSING_LIST_ITEM`: a list is missing an item before its last one.
- `LIST_TOO_LONG`: a list named in `allowMissingItems` has more items than its limit.

```ts
import { parseSubmission, isParseError } from '@conform-to/react/future';

export async function action({ request }) {
  try {
    const formData = await request.formData();
    const submission = parseSubmission(formData);

    // ...
  } catch (error) {
    if (isParseError(error)) {
      return new Response(null, { status: 400 });
    }

    throw error;
  }
}
```

### Limit server-side form submissions before parsing

When parsing server-side form submissions, enforce limits before passing the parsed data to `parseSubmission`. Common limits include the number of submitted parts/fields, total request size, uploaded file size, uploaded file count, and multipart header size.

For multipart requests, React Router recommends [`@remix-run/form-data-parser`](https://www.npmjs.com/package/@remix-run/form-data-parser), which provides `maxParts`, `maxTotalSize`, `maxFileSize`, `maxFiles`, and `maxHeaderSize` options. Frameworks may also provide request body limits, such as Next.js' `serverActions.bodySizeLimit` and Astro's `security.actionBodySizeLimit`.
