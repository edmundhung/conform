# formatResult

> The `formatResult` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

A helper that transforms Zod validation results into Conform's error format for form handling.

```ts
import { formatResult } from '@conform-to/zod/v3/future'; // Or import `@conform-to/zod/v4/future`.

const { error, value } = formatResult(result);
```

## Parameters

### `result: SafeParseReturnType<any, any>`

The Zod validation result to be formatted. This should be the result from `schema.safeParse()` or `schema.safeParseAsync()`.

### `options.formatIssues?: (issues: ZodIssue[], name: string) => ErrorShape`

Optional. A function to customize how zod issues are formatted for each field. This is particularly useful if you want to include additional information from the `ZodIssue` object in the error messages, or if you need to support internationalization.

```ts
const { error } = formatResult(result, {
  formatIssues: (issues, name) => {
    return issues.map((issue) => ({
      message: issue.message,
      code: issue.code,
      path: issue.path,
    }));
  },
});
```

## Returns

It returns an object containing both the formatted error and the parsed value:

```ts
{
  error: FormError<string[]> | null;
  value: Output | undefined;
}
```

The `error` is `null` when validation succeeds, and the `value` is `undefined` when it fails.

## Example

### Format Zod validation result on the server

```ts
import { coerceFormValue, formatResult } from '@conform-to/zod/v3/future';
import { parseSubmission, report } from '@conform-to/react/future';
import { z } from 'zod';
// If you are using Zod v4, import the helpers and `z` from the matching version:
// import { coerceFormValue, formatResult } from '@conform-to/zod/v4/future';
// import { z } from 'zod/v4';

// Form values are strings, so coerce them before validating numbers and booleans
const schema = coerceFormValue(
  z.object({
    email: z.string().email(),
    age: z.number().min(18),
    terms: z.boolean().refine((val) => val === true),
  }),
);

export async function action({ request }) {
  const formData = await request.formData();
  const submission = parseSubmission(formData);
  const result = schema.safeParse(submission.payload);

  if (!result.success) {
    return {
      result: report(submission, {
        error: formatResult(result).error,
      }),
    };
  }

  // Submission succeeded, process the parsed value with `result.data`
}
```

## Tips

### Customize error shapes

The `useForm` hook offers built-in support of standard schema through the `schema` option. However, if you need to customize the error shapes, you will need to use the `onValidate` option instead and format the result manually with `formatResult`.

```ts
import { useForm } from '@conform-to/react/future';
import { formatResult } from '@conform-to/zod/v3/future';
import { z } from 'zod';

const schema = z.object({
  // ...
});

function Example() {
  const { form, fields } = useForm({
    onValidate({ payload }) {
      const result = schema.safeParse(payload);
      return formatResult(result, {
        formatIssues(issues, name) {
          return issues.map(
            (issue) => `Field "${name}" is invalid: ${issue.message}`,
          );
        },
      });
    },
    onSubmit(event, { value }) {
      event.preventDefault();

      // This is called only if there are no validation errors with the parsed `value`.
    },
  });

  // ...
}
```
