# formatResult

> The `formatResult` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954) The yup future APIs require yup 1.x.

A helper that transforms the error thrown by yup into Conform's error format for form handling.

```ts
import { formatResult } from '@conform-to/yup/future';

const error = formatResult(validationError);
```

## Parameters

### `error: unknown`

The error thrown by `schema.validateSync()` or `schema.validate()`. Pass `{ abortEarly: false }` when validating to collect the errors of every field instead of the first one only. Anything other than a yup `ValidationError` is re-thrown.

### `options.formatIssues?: (issues: ValidationError[], name: string) => ErrorShape`

Optional. A function to customize how yup errors are formatted for each field. This is particularly useful if you want to include additional information from the `ValidationError` object, such as the test `type` or `params`, or if you need to support internationalization.

```ts
const error = formatResult(validationError, {
  formatIssues: (issues, name) => {
    return issues.map((issue) => ({
      message: issue.message,
      type: issue.type,
      params: issue.params,
    }));
  },
});
```

## Returns

The formatted error object:

```ts
FormError<string[]>;
```

## Example

### Format yup validation errors on the server

```ts
import { coerceFormValue, formatResult } from '@conform-to/yup/future';
import { parseSubmission, report } from '@conform-to/react/future';
import * as yup from 'yup';

const schema = coerceFormValue(
  yup.object({
    email: yup.string().required().email(),
    age: yup.number().required().min(18),
  }),
);

export async function action({ request }) {
  const formData = await request.formData();
  const submission = parseSubmission(formData);

  try {
    const value = await schema.validate(submission.payload, {
      abortEarly: false,
    });

    // Submission succeeded, process the parsed `value`
  } catch (error) {
    return {
      result: report(submission, {
        error: formatResult(error),
      }),
    };
  }
}
```

## Tips

### Validating yup schemas with configureForms

The `useForm` hook validates schemas through [Standard Schema](https://github.com/standard-schema/standard-schema), which yup supports from version 1.7, so yup schemas work without any setup. However, yup's Standard Schema validation is always asynchronous, even if none of your tests are async. This is a limitation of yup ([jquense/yup#2318](https://github.com/jquense/yup/issues/2318)), and it means:

- The `onValidate` option can't be used together with a yup schema.
- When the form is submitted, Conform waits for the validation to finish before submitting it.

To validate synchronously, or to support yup versions before 1.7, use `formatResult` in a `validateSchema` function:

```ts
import { configureForms } from '@conform-to/react/future';
import { formatResult, getConstraints, isSchema } from '@conform-to/yup/future';
import type { Schema } from 'yup';

export const { useForm } = configureForms({
  isSchema,
  getConstraints,
  validateSchema(schema, payload) {
    try {
      // If any of your tests are async, make `validateSchema` async and
      // use `await schema.validate()` instead
      const value = (schema as Schema).validateSync(payload, {
        abortEarly: false,
      });

      return { error: null, value };
    } catch (error) {
      return { error: formatResult(error) };
    }
  },
});
```

### Customize error shapes

To customize the error shapes for a single form, use the `onValidate` option and format the error manually with `formatResult`.

```ts
import { useForm } from '@conform-to/react/future';
import { formatResult } from '@conform-to/yup/future';

function Example() {
  const { form, fields } = useForm({
    onValidate({ payload }) {
      try {
        const value = schema.validateSync(payload, { abortEarly: false });

        return { error: null, value };
      } catch (error) {
        return {
          error: formatResult(error, {
            formatIssues(issues, name) {
              return issues.map(
                (issue) => `Field "${name}" is invalid: ${issue.message}`,
              );
            },
          }),
        };
      }
    },
    onSubmit(event, { value }) {
      event.preventDefault();

      // This is called only if there are no validation errors with the parsed `value`.
    },
  });

  // ...
}
```
