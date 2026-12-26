# configureForms

> The `configureForms` function is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

A factory function that creates customized form hooks based on the provided configurations. Use this to integrate Conform with any schema libraries, and to extend form and fields metadata for UI component libraries.

```ts
import { configureForms } from '@conform-to/react/future';

const { FormProvider, useForm, useFormMetadata, useField, useIntent } =
  configureForms({
    // configs...
  });
```

## Options

### `intentName?: string`

The name of the submit button field that indicates the submission intent. Default is `'__intent__'`.

This is an advanced option. You typically don't need to change this unless you have conflicts with existing field names.

### `serialize?: (value, ctx) => FormValue | null | undefined`

A custom serializer for converting form values.

- `ctx.name` is the field name being serialized when available.
- `ctx.defaultSerialize(value)` lets you delegate values you are not customizing to the default serializer.

If not provided, Conform uses a default serializer with the following behavior:

- boolean:
  - true → 'on'
  - false → null
- Date:
  - Converted to UTC datetime string without trailing `Z` (e.g. `2026-01-01T12:00:00.000`)
- number / bigint:
  - Converted to string using `.toString()`
- string / File:
  - Returned as-is

This is an advanced option. You typically don't need to change this unless you have special serialization requirements.

### `intents?: Record<string, IntentHandler>`

Intent handlers available to every form created by this factory.

Use this to add custom methods to [`useIntent`](./useIntent.md) and the `intent` object returned by [`useForm`](./useForm.md).

### `customState?: Record<string, CustomStateHandler>`

Custom state handlers available to every form created by this factory.

Use [`defineCustomState`](./defineCustomState.md) to define custom state that can be read from `form.customState`.

### `shouldValidate?: 'onSubmit' | 'onBlur' | 'onInput'`

Determines when validation should run for the first time on a field. Default is `onSubmit`.

This option sets the default validation timing for all forms in your application. Individual forms can override this by passing their own `shouldValidate` option to [useForm](./useForm.md).

### `shouldRevalidate?: 'onSubmit' | 'onBlur' | 'onInput'`

Determines when validation should run again after the field has been validated once. Default is the same as `shouldValidate`.

This is useful when you want an immediate update after the user has interacted with a field. For example, validate on blur initially, but revalidate on every input after the first validation.

### `isError?: (error: unknown) => error is BaseErrorShape`

Type guard that defines your custom error shape for TypeScript inference. Use the `shape<T>()` helper to create a type-only marker:

```ts
import { configureForms, shape } from '@conform-to/react/future';

const { useForm } = configureForms({
  isError: shape<string[]>(),
});
```

The `shape<T>()` helper always returns `true` at runtime. It exists purely to capture the type parameter for compile-time checking.

### `isSchema?: (schema: unknown) => schema is BaseSchema`

Type guard that determines what schemas are accepted by `useForm(schema, options)`.

### `validateSchema?: (schema, payload, options?) => { error, value? }`

Validates form data against a schema. Returns validation errors and optionally the parsed value.

### `getConstraints?: (schema) => Record<string, ValidationAttributes> | undefined`

Extracts HTML validation attributes (required, minLength, pattern, etc.) from a schema.

`useForm` reuses the extracted constraints while the schema stays the same. Pass a new schema object when the rules change. Providing `constraint` explicitly skips `getConstraints`.

### `extendFormMetadata?: (metadata) => CustomFormMetadata`

Extends form metadata with custom properties. The returned object is merged into the form metadata.

### `extendFieldMetadata?: (metadata, ctx) => CustomFieldMetadata`

A function that extends field metadata with custom properties. This is particularly useful when integrating with UI libraries or custom form components.

Use `ctx.when` for properties that depend on the field's shape.

Reading `fields.title` multiple times from the same fieldset reuses the same metadata object. Conform calls `extendFieldMetadata` on the first read, not on every access.

## Returns

An object containing customized versions of the form hooks:

### `FormProvider`

React component that provides form context. See [FormProvider](./FormProvider.md).

### `useForm`

Main form hook with schema-first signature support. See [useForm](./useForm.md).

### `useFormMetadata`

Hook to access form metadata from context. See [useFormMetadata](./useFormMetadata.md).

### `useField`

Hook to access field metadata from context. See [useField](./useField.md).

### `useIntent`

Hook to get an intent dispatcher. See [useIntent](./useIntent.md).

### `resolveSubmission`

Helper to parse and resolve a submission payload with the factory's configured global intent handlers. See [resolveSubmission](./resolveSubmission.md).

### `config`

The resolved configuration object. Spread this into another `configureForms` call to reuse and extend the configuration:

```ts
const base = configureForms({
  getConstraints,
  shouldValidate: 'onBlur',
});

// Extend base config with custom field metadata
const { useForm } = configureForms({
  ...base.config,
  extendFieldMetadata(metadata) {
    return {
      /* ... */
    };
  },
});
```

## Tips

### Extracting HTML constraints from schema

Use `getConstraints` to derive HTML validation attributes (`required`, `minLength`, `pattern`, etc.) from your schema:

```ts
// For Zod v3
import { getConstraints } from '@conform-to/zod/v3/future';

// For Zod v4
import { getConstraints } from '@conform-to/zod/v4/future';

// For Valibot
import { getConstraints } from '@conform-to/valibot/future';

// For Yup
import { getConstraints } from '@conform-to/yup/future';
```

```ts
import { configureForms } from '@conform-to/react/future';
import { getConstraints } from '@conform-to/zod/v3/future';

export const { useForm } = configureForms({
  getConstraints,
});
```

### Customizing schema validation

By default, Conform supports [Standard Schema](https://github.com/standard-schema/standard-schema) which works with Zod, Valibot and Yup (1.7 or later) out of the box. Yup always validates asynchronously this way; see [Validating yup schemas with configureForms](../../yup/future/formatResult.md#validating-yup-schemas-with-configureforms) to validate synchronously.

If you need custom validation behavior (e.g., custom error formatting) or to support other schema libraries, provide your own `isSchema` and `validateSchema` functions. You can also augment the `CustomSchemaTypes` interface for full type inference:

```ts
import { configureForms } from '@conform-to/react/future';
import { formatResult } from '@conform-to/zod/v3/future';
import type { ZodTypeAny, input, output } from 'zod';
import { z } from 'zod';

declare module '@conform-to/react/future' {
  interface CustomSchemaTypes<Schema> {
    input: Schema extends ZodTypeAny ? input<Schema> : never;
    output: Schema extends ZodTypeAny ? output<Schema> : never;
    options: Schema extends ZodTypeAny ? { errorMap?: z.ZodErrorMap } : never;
  }
}

export const { useForm } = configureForms({
  isSchema(schema): schema is z.ZodTypeAny {
    return schema instanceof z.ZodType;
  },
  validateSchema(schema, payload, options) {
    try {
      const result = schema.safeParse(payload, options);
      return formatResult(result);
    } catch {
      return schema.safeParseAsync(payload, options).then(formatResult);
    }
  },
});
```

### Integrating with UI libraries

Use `extendFormMetadata` and `extendFieldMetadata` to generate props objects that match your UI library's API:

```ts
import { configureForms, shape } from '@conform-to/react/future';

configureForms({
  extendFormMetadata(metadata) {
    return {
      get props() {
        return {
          ...metadata.props,
          isInvalid: !metadata.valid,
          errors: metadata.errors,
        } satisfies Partial<React.ComponentProps<typeof Form>>;
      },
    };
  },
  extendFieldMetadata(metadata, { when }) {
    return {
      // Available on all fields
      get textFieldProps() {
        return {
          name: metadata.name,
          defaultValue: metadata.defaultValue,
          required: metadata.required,
          isInvalid: !metadata.valid,
          errors: metadata.errors,
        } satisfies Partial<React.ComponentProps<typeof TextField>>;
      },
      // Only available for fields with a specific shape
      get dateRangePickerProps() {
        return when(
          metadata,
          shape<{ start: string; end: string }>(),
          ({ valid, errors, getFieldset }) => {
            const rangeFields = getFieldset();

            return {
              startName: rangeFields.start.name,
              endName: rangeFields.end.name,
              defaultValue: {
                start: rangeFields.start.defaultValue,
                end: rangeFields.end.defaultValue,
              },
              isInvalid: !valid,
              errors,
            } satisfies Partial<React.ComponentProps<typeof DateRangePicker>>;
          },
        );
      },
    };
  },
});
```

### Exporting types for custom metadata

Use `InferBaseErrorShape`, `InferCustomFormMetadata`, and `InferCustomFieldMetadata` to extract the custom parts from your configuration, then compose them with the base `FormMetadata`, `FieldMetadata`, or `Fieldset` types:

```ts
import {
  configureForms,
  type FormMetadata as BaseFormMetadata,
  type FieldMetadata as BaseFieldMetadata,
  type Fieldset as BaseFieldset,
  type InferBaseErrorShape,
  type InferCustomFormMetadata,
  type InferCustomFieldMetadata,
} from '@conform-to/react/future';

const forms = configureForms({
  extendFieldMetadata(metadata) {
    return {
      get inputProps() {
        return { name: metadata.name, defaultValue: metadata.defaultValue };
      },
    };
  },
});

// Extract inferred types from config
type BaseErrorShape = InferBaseErrorShape<typeof forms.config>;
type CustomFormMetadata = InferCustomFormMetadata<typeof forms.config>;
type CustomFieldMetadata = InferCustomFieldMetadata<typeof forms.config>;

// Re-export composed types with your custom metadata
export type FormMetadata<ErrorShape extends BaseErrorShape = BaseErrorShape> =
  BaseFormMetadata<ErrorShape, CustomFormMetadata, CustomFieldMetadata>;

export type FieldMetadata<
  FieldShape,
  ErrorShape extends BaseErrorShape = BaseErrorShape,
> = BaseFieldMetadata<FieldShape, ErrorShape, CustomFieldMetadata>;

export type Fieldset<
  FieldShape,
  ErrorShape extends BaseErrorShape = BaseErrorShape,
> = BaseFieldset<FieldShape, ErrorShape, CustomFieldMetadata>;

export const useForm = forms.useForm;
export const FormProvider = forms.FormProvider;
```

### Defining global custom intents

Use [`defineIntent`](./defineIntent.md) together with the `intents` option to register app-wide custom intent handlers:

```ts
import { configureForms, defineIntent } from '@conform-to/react/future';

const duplicateTask = defineIntent<
  (name: string, index: number) => void,
  { name: string; index: number }
>({
  // ...
});

export const forms = configureForms({
  intents: {
    duplicateTask,
  },
});
```
