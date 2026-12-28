# parseWithZod

A helper that returns an overview of the submission by parsing the form data with the provided zod schema.

```tsx
const submission = parseWithZod(payload, options);
```

## Parameters

### `payload`

It could be either the **FormData** or **URLSearchParams** object depending on how the form is submitted.

### `options.schema`

Either a zod schema or a function that returns a zod schema.

### `options.async`

Set it to **true** if you want to parse the form data with **safeParseAsync** method from the zod schema instead of **safeParse**.

### `options.errorMap`

A zod [error map](https://github.com/colinhacks/zod/blob/v3/ERROR_HANDLING.md#contextual-error-map) to be used when parsing the form data. Zod v3 only.

### `options.error`

The Zod v4 equivalent of `errorMap`, accepted by `parseWithZod` from `@conform-to/zod/v4`. See [per-parse error customization](https://zod.dev/error-customization#per-parse-error-customization).

### `options.formatError`

A function that let you customize the error structure and include additional metadata as needed.

### `options.disableAutoCoercion`

Set it to **true** if you want to disable [automatic type coercion](#automatic-type-coercion) and manage how the form data is parsed yourself.

### `options.allowMissingItems`

> **Deprecated:** A temporary workaround for existing forms with lists that are missing an item. Not recommended. If you believe there's a legitimate use case, please [start a discussion](https://github.com/edmundhung/conform/discussions).

By default, `parseWithZod` throws a `ParseError` if a list is missing an item before its last one, e.g. form data with `tasks[0].title` and `tasks[2].title` but nothing under `tasks[1]`. Each list is checked on its own, including lists inside list items.

This option lets the lists you name skip items, as long as each has at most the given number of items, counting the missing ones. Lists that aren't missing an item aren't limited.

```ts
const submission = parseWithZod(formData, {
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
import { useForm } from '@conform-to/react';
import { parseWithZod } from '@conform-to/zod';
// If you are using Zod v4, update the imports:
// import { parseWithZod } from '@conform-to/zod/v4';
import { z } from 'zod';

const schema = z.object({
  email: z.string().email(),
  password: z.string(),
});

function Example() {
  const [form, fields] = useForm({
    onValidate({ formData }) {
      return parseWithZod(formData, { schema });
    },
  });

  // ...
}
```

## Tips

### Automatic type coercion

By default, `parseWithZod` will strip empty value and coerce form value to the correct type by introspecting the schema and inject extra preprocessing steps using the [coerceFormValue](./coerceFormValue) helper internally.

If you want to customize this behavior, you can disable automatic type coercion by setting `options.disableAutoCoercion` to `true` and manage it yourself.

```tsx
import { parseWithZod } from '@conform-to/zod';
import { useForm } from '@conform-to/react';
import { z } from 'zod';

const schema = z.object({
  // Strip empty value and coerce the number yourself
  amount: z.preprocess((value) => {
    if (typeof value !== 'string') {
      return value;
    }

    if (value === '') {
      return undefined;
    }

    return Number(value.trim().replace(/,/g, ''));
  }, z.number()),
});

function Example() {
  const [form, fields] = useForm({
    onValidate({ formData }) {
      return parseWithZod(formData, {
        schema,
        disableAutoCoercion: true,
      });
    },
  });

  // ...
}
```

### Using Zod v4

If you are using Zod v4, make sure to import from `@conform-to/zod/v4` instead of `@conform-to/zod`:

```tsx
import { parseWithZod } from '@conform-to/zod/v4';
import { z } from 'zod'; // or 'zod/mini'
```

Using the wrong import will result in an error like `Export named 'ZodEffects' not found in module`.
