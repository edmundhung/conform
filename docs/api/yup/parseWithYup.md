# parseWithYup

A helper that returns an overview of the submission by parsing the form data with the provided yup schema.

```tsx
const submission = parseWithYup(payload, options);
```

## Parameters

### `payload`

It could be either the **FormData** or **URLSearchParams** object depending on how the form is submitted.

### `options`

#### `schema`

Either a yup schema or a function that returns a yup schema.

#### `async`

Set it to **true** if you want to parse the form data with **validate** method from the yup schema instead of **validateSync**.

#### `allowMissingItems`

> **Deprecated:** A temporary workaround for existing forms with lists that are missing an item. Not recommended. If you believe there's a legitimate use case, please [start a discussion](https://github.com/edmundhung/conform/discussions).

By default, `parseWithYup` throws a `ParseError` if a list is missing an item before its last one, e.g. form data with `tasks[0].title` and `tasks[2].title` but nothing under `tasks[1]`. Each list is checked on its own, including lists inside list items.

This option lets the lists you name skip items, as long as each has at most the given number of items, counting the missing ones. Lists that aren't missing an item aren't limited.

```ts
const submission = parseWithYup(formData, {
  schema,
  allowMissingItems: {
    // `tasks` can skip items, as long as it has at most 10 items
    tasks: 10,
    // The `tags` list of every task can skip items too, with at most 5 each
    'tasks[].tags': 5,
  },
});
```

## Example

```tsx
import { parseWithYup } from '@conform-to/yup';
import { useForm } from '@conform-to/react';
import * as yup from 'yup';

const schema = yup.object({
  email: yup.string().email(),
  password: yup.string(),
});

function Example() {
  const [form, fields] = useForm({
    onValidate({ formData }) {
      return parseWithYup(formData, { schema });
    },
  });

  // ...
}
```
