# useForm

> The `useForm` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

The main React hook for Conform. It manages validation state (errors, touched, valid) that updates on events like submit or blur, not on every keystroke. This keeps re-renders minimal.

```ts
import { useForm } from '@conform-to/react/future';

const manual = useForm(options);
const withSchema = useForm(schema, options);
```

## Schema

Pass a [standard schema](https://standardschema.dev/) as the first argument with `useForm(schema, options)` to enable schema validation and schema-derived type inference.

When a schema is provided:

- Conform runs schema validation before `onValidate`
- `onValidate` can still add or replace validation errors
- `ctx.schemaValue` contains the parsed schema value when validation succeeds, and is `undefined` when it fails
- `schemaOptions` is forwarded to the configured schema validator

The exported `useForm` function accepts Standard Schema compatible libraries. Use [configureForms](./configureForms.md) to support other schema types.

Use `useForm(options)` when you want manual validation only.

## Options

A configuration object with the following properties:

### `id?: string`

Optional form identifier. If not provided, a unique ID is automatically generated with [useId()](https://react.dev/reference/react/useId).

### `key?: string`

Optional key for form state reset. When the key changes, the form resets to its initial state.

### `defaultValue?: DefaultValue<FormShape> | URLSearchParams`

Initial form values. This can be either:

- A partial object matching your form structure
- A `URLSearchParams` object

With `URLSearchParams`, fields that can't be parsed, such as a malformed name or a list that is missing an item, are left out.

### `allowMissingItems?: Record<string, number>`

> **Deprecated:** A temporary workaround for existing forms with lists that are missing an item. See [`parseSubmission`](./parseSubmission.md) for how it works.

### `serialize?: (value, ctx) => FormValue | null | undefined`

A custom serialization function for converting form values.

- `ctx.name` is the field name being serialized when available.
- `ctx.defaultSerialize(value)` lets you delegate values you are not customizing to the resolved default serializer.

The default serializer can be configured via [configureForms](./configureForms.md).

### `intents?: Record<string, IntentHandler>`

Custom intent handlers available only to this form instance.

Use this when you want to add custom methods to the returned `intent` dispatcher without making them global through [`configureForms`](./configureForms.md).

### `customState?: Record<string, CustomStateHandler>`

Custom state handlers available only to this form instance.

Use [`defineCustomState`](./defineCustomState.md) to define custom state that can be read from `form.customState`.

The handler map is captured when the form mounts and does not change when the form is reset.

### `constraint?: Record<string, ValidationAttributes>`

HTML validation attributes for fields (`required`, `minLength`, `pattern`, etc.).

### `schemaOptions?: InferOptions<Schema>`

Options forwarded to the configured schema validator when using `useForm(schema, options)`.

The exact shape depends on the schema integration configured through [configureForms](./configureForms.md).

### `shouldValidate?: 'onSubmit' | 'onBlur' | 'onInput'`

When to start validation. Defaults to `'onSubmit'`.

### `shouldRevalidate?: 'onSubmit' | 'onBlur' | 'onInput'`

When to revalidate fields that have been touched. Defaults to same as `shouldValidate`.

### `lastResult?: SubmissionResult<ErrorShape> | null`

Server-side submission result for form state synchronization.

A result is ignored if the form changed after it was submitted, such as through user input, an intent, or a new `key`. Changes that don't fire an `input` event, such as a native form reset, are not detected.

### `onValidate?: ValidateHandler<ErrorShape, Value>`

Custom validation handler. Can be skipped when a schema is passed as the first argument, or combined with schema validation to customize validation errors.

Return the validation errors, or `null` when there are none. Return `undefined` to leave the validation to the server, such as a check that needs a database. The form is then submitted to the server, including for `intent.validate()`.

### `onError?: ErrorHandler<ErrorShape>`

Error handling callback triggered when validation errors occur. By default, it focuses the first invalid field.

### `onSubmit?: SubmitHandler<ErrorShape, Value>`

Form submission handler called when the form is submitted with no validation errors.

The second argument includes the submitted `formData`, the validated `value`, and an `update()` function for applying the result. Pass `targetValue` to update or reset the form to a specific value:

```tsx
onSubmit(event, { value, update }) {
  event.preventDefault();
  update({
    reset: true,
    targetValue: value,
  });
}
```

Like `lastResult`, `update()` is ignored if the form changed after it was submitted.

The `value` option on `update()` is deprecated. It remains an alias for `targetValue`; when both options are provided, `targetValue` takes precedence.

### `onInput?: InputHandler`

Input event handler for custom input event logic.

### `onBlur?: BlurHandler`

Blur event handler for custom focus handling logic.

## Returns

The hook returns an object with three properties:

### `form: FormMetadata<ErrorShape>`

Form-level metadata and state. See [`useFormMetadata`](./useFormMetadata.md) for complete documentation.

### `fields: Fieldset<FormShape>`

Fieldset object containing all form fields as properties. Equivalent to calling `form.getFieldset()` without a name. Access field metadata via `fields.fieldName`. See [`useField`](./useField.md) for field metadata documentation.

### `intent: IntentDispatcher`

Intent dispatcher for programmatic form actions. Same functionality as [`useIntent`](./useIntent.md) but already connected to this form.

It includes the built-in intent methods plus any custom intents configured through [`configureForms`](./configureForms.md) or this form's own `intents` option.

## Examples

### Basic form setup

```tsx
import { useForm } from '@conform-to/react/future';

function ContactForm() {
  const { form, fields } = useForm({
    onValidate({ payload, error }) {
      if (!payload.email) {
        error.fieldErrors.email = ['Email is required'];
      } else if (!payload.email.includes('@')) {
        error.fieldErrors.email = ['Email is invalid'];
      }

      return error;
    },
  });

  return (
    <form {...form.props}>
      <div>
        <label htmlFor={fields.email.id}>Email</label>
        <input
          type="email"
          id={fields.email.id}
          name={fields.email.name}
          defaultValue={fields.email.defaultValue}
        />
        <div>{fields.email.errors}</div>
      </div>
      <button type="submit">Submit</button>
    </form>
  );
}
```

### With schema validation

```tsx
import { useForm } from '@conform-to/react/future';
import { z } from 'zod';

const schema = z.object({
  email: z.string().email('Email is invalid'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

function LoginForm() {
  const { form, fields } = useForm(schema, {
    shouldValidate: 'onBlur',
  });

  return (
    <form {...form.props}>
      <input
        type="email"
        name={fields.email.name}
        defaultValue={fields.email.defaultValue}
      />
      <div>{fields.email.errors}</div>
      <input
        type="password"
        name={fields.password.name}
        defaultValue={fields.password.defaultValue}
      />
      <div>{fields.password.errors}</div>

      <button type="submit" disabled={!form.valid}>
        Login
      </button>
    </form>
  );
}
```

### Using intent dispatcher

```tsx
import { useForm } from '@conform-to/react/future';

function DynamicForm() {
  const { form, fields, intent } = useForm({
    defaultValue: {
      items: ['First item'],
    },
  });
  const items = fields.items.getFieldList();

  return (
    <form {...form.props}>
      {items.map((item, index) => (
        <div key={item.key}>
          <label htmlFor={item.id}>Item {index + 1}</label>
          <input
            id={item.id}
            name={item.name}
            defaultValue={item.defaultValue}
          />
          <div>{item.errors}</div>

          <button
            type="button"
            onClick={() => intent.remove({ name: 'items', index })}
          >
            Remove
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={() => intent.insert({ name: 'items', defaultValue: '' })}
      >
        Add Item
      </button>

      <button>Submit</button>
    </form>
  );
}
```

## Tips

### Staged validation for slow async checks

Staged validation lets `onValidate` apply the known validation result immediately while a slower asynchronous check continues. Return `{ result, pending }` to provide both stages:

```tsx
const schema = z.object({
  email: z.string().email('Email is invalid'),
});

const { form } = useForm(schema, {
  onValidate({ schemaValue, error }) {
    // `schemaValue` is undefined when the schema validation fails
    if (!schemaValue) {
      return error;
    }

    return {
      result: error,
      pending: isEmailAvailable(schemaValue.email)
        .then((available) =>
          available
            ? error
            : {
                formErrors: error.formErrors,
                fieldErrors: {
                  ...error.fieldErrors,
                  email: ['Email is already used'],
                },
              },
        )
        .catch(() => ({
          formErrors: error.formErrors,
          fieldErrors: {
            ...error.fieldErrors,
            email: ['Could not check the email. Please try again.'],
          },
        })),
    };
  },
});
```

`result` is applied immediately. The `pending` promise replaces rather than merges with `result`, so it should resolve to a full validation result that includes any errors already present in `result`.

When the form is submitted, `onSubmit` is called only after `pending` resolves with no errors. If `pending` rejects, the form isn't submitted and no error is shown, so catch the failure and resolve to an error, as the example does.

### Field access patterns

Choose the appropriate pattern based on your needs:

- **Static fields**: Use `fields.fieldName` directly
- **Dynamic field**: Use `form.getField(name)`, `form.getFieldset(name)` or `form.getFieldList(name)` to access fields by name
- **Field components**: Use [`useField`](./useField.md) or [`useFormMetadata`](./useFormMetadata.md) in child components
