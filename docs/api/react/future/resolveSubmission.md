# resolveSubmission

> The `resolveSubmission` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

`resolveSubmission` interprets the intent in a parsed submission and returns the form value produced by it. This lets a server action distinguish a submit intent from a form intent, such as inserting or removing a list item, and validate the updated form value before reporting it back. Use it to support form intent controls through native form submissions as part of progressive enhancement.

```ts
import {
  parseSubmission,
  resolveSubmission,
  report,
  isParseError,
} from '@conform-to/react/future';

const schema = z.object({
  // ...
});

export async function action({ request }) {
  const formData = await request.formData();

  try {
    const submission = parseSubmission(formData);
    const { intent, targetValue } = resolveSubmission(submission);
    const result = schema.safeParse(targetValue);

    if (intent.type !== 'submit' || !result.success) {
      return report(submission, {
        targetValue,
        error: result.success ? null : result.error,
      });
    }

    await save(result.data);

    return report(submission, {
      reset: true,
    });
  } catch (error) {
    if (isParseError(error)) {
      return new Response(null, { status: 400 });
    }

    throw error;
  }
}
```

## Parameters

### `submission: Submission`

The submission object returned by [`parseSubmission`](./parseSubmission.md).

### `options.handlers?: Record<string, IntentHandler>`

Optional intent handlers used to extend or override the default intent handlers for this call.

### `options.allowMissingItems?: Record<string, number>`

> **Deprecated:** A temporary workaround for existing forms with lists that are missing an item. See [`parseSubmission`](./parseSubmission.md) for how it works.

`resolveSubmission` throws a `ParseError` if an intent would leave a list missing an item, unless the list is named here and stays within its limit.

## Returns

An object with the following properties:

- `intent`, the resolved submit intent or form intent
- `targetValue`, the value to validate or save

### Intent resolution

`submission.intent` is the raw intent value. It resolves as follows:

- A missing intent value becomes `{ type: 'submit', payload: undefined }`.
- Values matching the complete `type(...)` pattern are treated as form intents and resolve through their registered handlers.
- Every other value becomes a submit intent carrying the original value. For example, `delete` becomes `{ type: 'submit', payload: 'delete' }`.

This allows submit intents to share a field name with form intents:

```ts
const submission = parseSubmission(formData, { intentName: 'intent' });
const { intent, targetValue } = resolveSubmission(submission);

if (intent.type === 'submit') {
  switch (intent.payload) {
    case 'delete':
      // Delete the validated target value
      break;
    case 'save':
    case undefined:
      // Save the validated target value
      break;
  }
}
```

### Invalid form intents

`resolveSubmission` throws a `ParseError` with `code: 'INVALID_INTENT'` if a form intent's type isn't registered, its arguments are malformed, or its handler rejects or fails to apply them. If the value an intent produces has a list that is missing an item or a `__proto__` key, it throws `MISSING_LIST_ITEM` or `INVALID_NAME` instead, like [`parseSubmission`](./parseSubmission.md) does for form data. Use `isParseError` to respond with a 400, as in the example above.
