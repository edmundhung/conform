import type {
	CustomSerialize,
	FormError,
	FormValue,
	SubmissionResult,
	ValidationAttributes,
	Control as BaseControl,
	CustomStateHandler,
	DefaultValue,
	ErrorHandler,
	Fieldset,
	FormState,
	FormInstance,
	CreateFormOptions,
	FormCustomState,
	FormMetadata as DomFormMetadata,
	IntentDispatcher,
	IntentHandler,
	BaseFieldMetadata,
	DefineConditionalField,
	DefaultIntentHandlers,
	MaybePromise,
	Prettify,
	SubmitContext,
	ValidateHandler,
	StandardSchemaV1,
	CustomStateDefinition,
	FormIntent,
	ParseSubmissionOptions,
} from '@conform-to/dom/future';

export type * from '@conform-to/dom/future';

export type Control<
	Value = DefaultControlValue,
	DefaultValue = Value,
	Payload = unknown,
> = BaseControl<Value, DefaultValue, Payload> & {
	/**
	 * A ref object containing the form element associated with the registered base control.
	 * Use this with hooks like useFormData() and useIntent().
	 */
	formRef: React.RefObject<HTMLFormElement | null>;
};

type DefaultControlValue = string | string[] | File | File[] | FileList;

export interface FormContext<
	ErrorShape = any,
	CustomState extends Record<string, unknown> = {},
> {
	/** The form's unique identifier */
	formId: string;
	/** The name of the submit button field that indicates the submission intent. */
	intentName: string;
	/** Internal form state with validation results and field data */
	state: FormState<ErrorShape, CustomState>;
	/** The form instance from `@conform-to/dom/future`, used to read metadata */
	form: FormInstance<ErrorShape, any, any>;
	/** The options of the render that created this context */
	formOptions: CreateFormOptions<ErrorShape, any, any>;
	/** Form submission event handler */
	handleSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
	/** Input event handler for form-wide input events */
	handleInput: (event: React.FormEvent) => void;
	/** Blur event handler for form-wide blur events */
	handleBlur: (event: React.FocusEvent) => void;
}

/** Form-level metadata and state object containing validation status, errors, and field access methods. */
export type FormMetadata<
	ErrorShape = any,
	CustomFormMetadata extends Record<string, unknown> = {},
	CustomFieldMetadata extends Record<string, unknown> = {},
	CustomState extends Record<string, unknown> = {},
> = DomFormMetadata<
	ErrorShape,
	CustomFormMetadata,
	CustomFieldMetadata,
	CustomState
> &
	Readonly<{
		/** Form props object for spreading onto the <form> element. */
		props: Readonly<{
			id: string;
			onSubmit: React.FormEventHandler<HTMLFormElement>;
			onBlur: React.FocusEventHandler<HTMLFormElement>;
			onInput: React.FormEventHandler<HTMLFormElement>;
			noValidate: boolean;
		}>;
		/** The current state of the form */
		context: FormContext<ErrorShape, CustomState>;
	}>;

/**
 * Form metadata without custom extensions. This is the type received in `extendFormMetadata`.
 */
export type BaseFormMetadata<
	ErrorShape = any,
	CustomState extends Record<string, unknown> = {},
> = FormMetadata<ErrorShape, {}, {}, CustomState>;

/** Reference to a form element. Can be either a React ref object or a form ID string. */
export type FormRef =
	| React.RefObject<
			| HTMLFormElement
			| HTMLFieldSetElement
			| HTMLInputElement
			| HTMLSelectElement
			| HTMLTextAreaElement
			| HTMLButtonElement
			| null
	  >
	| string;

export type Selector<FormValue, Result> = (
	formData: FormValue,
	lastResult: Result | undefined,
) => Result;

export type UseFormDataOptions<Value = undefined> = {
	/**
	 * Set to `true` to preserve file inputs and receive a `FormData` object in the selector.
	 * If omitted or `false`, the selector receives a `URLSearchParams` object, where all values are coerced to strings.
	 */
	acceptFiles?: boolean;
	/**
	 * The fallback value to return when the form element is not available (e.g., on SSR or initial client render).
	 * If not provided, the hook returns `undefined` when the form is unavailable.
	 */
	fallback?: Value;
};

export interface CustomSchemaTypes<Schema = unknown> {
	// Empty by default - users augment this interface
}

/**
 * Infer schema options type.
 * Uses CustomSchemaTypes if augmented, otherwise returns never.
 */
export type InferOptions<Schema> = [Schema] extends [undefined]
	? never
	: CustomSchemaTypes<Schema> extends { options: infer T }
		? T
		: never;

/**
 * Resolved configuration from configureForms factory.
 * Properties with defaults are required, others remain optional.
 */
export type FormsConfig<
	BaseErrorShape,
	BaseSchema,
	SchemaErrorShape,
	CustomFormMetadata extends Record<string, unknown>,
	CustomFieldMetadata extends Record<string, unknown>,
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>>,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, BaseErrorShape>
	>,
> = {
	/**
	 * The name of the submit button field that indicates the submission intent.
	 * @default "__intent__"
	 */
	intentName: string;
	/**
	 * A custom serializer for converting form values.
	 */
	serialize?: CustomSerialize | undefined;
	/**
	 * Intent handlers available to every form created by this factory.
	 */
	intents?: CustomIntentHandlers;
	/**
	 * Custom state available to every form created by this factory.
	 */
	customState?: CustomStateDefinition<
		CustomStateHandlers,
		CustomIntentHandlers
	>;
	/**
	 * Determines when validation should run for the first time on a field.
	 * @default "onSubmit"
	 */
	shouldValidate: 'onSubmit' | 'onBlur' | 'onInput';
	/**
	 * Determines when validation should run again after the field has been validated once.
	 * @default Same as shouldValidate
	 */
	shouldRevalidate: 'onSubmit' | 'onBlur' | 'onInput';
	/**
	 * Runtime type guard to check if a value is a schema.
	 * Used to determine if the first argument to useForm is a schema or options object.
	 *
	 * **Example:**
	 * ```ts
	 * import { configureForms } from '@conform-to/react/future';
	 * import {
	 *   isSchema,
	 *   validateSchema,
	 *   getConstraints,
	 * } from '@conform-to/zod/v3/future';
	 *
	 * const { useForm } = configureForms({
	 *   isSchema,
	 *   validateSchema,
	 *   getConstraints,
	 * });
	 * ```
	 */
	isSchema: (schema: unknown) => schema is BaseSchema;
	/**
	 * Validates a schema against form payload.
	 */
	validateSchema: <Schema extends BaseSchema>(
		schema: Schema,
		payload: Record<string, FormValue>,
		options?: InferOptions<Schema>,
	) => MaybePromise<{
		error: FormError<SchemaErrorShape> | null;
		value?: InferOutput<Schema>;
	}>;
	/**
	 * A type guard function to specify the shape of error objects.
	 */
	isError?: (error: unknown) => error is BaseErrorShape;
	/**
	 * Extracts HTML validation constraints from a schema.
	 */
	getConstraints?: <Schema extends BaseSchema>(
		schema: Schema,
	) => Record<string, ValidationAttributes> | undefined;
	/**
	 * Extends form metadata with custom properties.
	 */
	extendFormMetadata?: <ErrorShape extends BaseErrorShape>(
		metadata: BaseFormMetadata<
			ErrorShape,
			FormCustomState<CustomStateHandlers>
		>,
	) => CustomFormMetadata;
	/**
	 * Extends field metadata with custom properties.
	 * Use `when` for properties that depend on the field shape.
	 */
	extendFieldMetadata?: <FieldShape, ErrorShape extends BaseErrorShape>(
		metadata: BaseFieldMetadata<FieldShape, ErrorShape>,
		ctx: {
			form: BaseFormMetadata<ErrorShape, FormCustomState<CustomStateHandlers>>;
			when: DefineConditionalField;
		},
	) => CustomFieldMetadata;
};

export type NonPartial<T> = {
	[K in keyof Required<T>]: T[K];
};

export type RequireKey<T, K extends keyof T> = Prettify<
	Omit<T, K> & {
		[P in K]-?: Exclude<T[P], undefined>;
	}
>;

export type BaseSchemaType = StandardSchemaV1<any, any>;

/**
 * Infer schema input type.
 * For StandardSchemaV1 schemas (zod, valibot, etc.), uses StandardSchemaV1.InferInput.
 * For other schemas, uses CustomSchemaTypes if augmented.
 */
export type InferInput<Schema> = Schema extends StandardSchemaV1
	? StandardSchemaV1.InferInput<Schema>
	: CustomSchemaTypes<Schema> extends { input: infer T }
		? T
		: Record<string, any>;

export type InferFormShape<Schema> =
	InferInput<Schema> extends Record<string, any>
		? InferInput<Schema>
		: Record<string, any>;

/**
 * Infer schema output type.
 * For StandardSchemaV1 schemas (zod, valibot, etc.), uses StandardSchemaV1.InferOutput.
 * For other schemas, uses CustomSchemaTypes if augmented.
 */
export type InferOutput<Schema> = Schema extends undefined
	? undefined
	: Schema extends StandardSchemaV1
		? StandardSchemaV1.InferOutput<Schema>
		: CustomSchemaTypes<Schema> extends { output: infer T }
			? T
			: unknown;

export type FormOptions<
	FormShape extends Record<string, any> = Record<string, any>,
	ErrorShape = any,
	Value = undefined,
	Schema = undefined,
	SchemaErrorShape = ErrorShape,
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	GlobalIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, any>
	> = {},
> = {
	/** Optional form identifier. If not provided, a unique ID is automatically generated. */
	id?: string | undefined;
	/** Optional key for form state reset. When the key changes, the form resets to its initial state. */
	key?: string | undefined;
	/** Server-side submission result for form state synchronization. */
	lastResult?: SubmissionResult<ErrorShape> | null | undefined;
	/** Form submission handler called when the form is submitted with no validation errors. */
	onSubmit?:
		| SubmitHandler<FormShape, NoInfer<ErrorShape>, NoInfer<Value>>
		| undefined;
	/**
	 * Initial form values. Can be a partial object matching your form structure or
	 * URL search parameters.
	 */
	defaultValue?: DefaultValue<FormShape> | URLSearchParams | undefined;
	/**
	 * Override serialization for specific fields on this form and delegate the rest
	 * to the configured global serializer.
	 */
	serialize?: CustomSerialize | undefined;
	/**
	 * Custom intent handlers available only to this form instance.
	 */
	intents?: CustomIntentHandlers | undefined;
	/**
	 * Custom state available only to this form instance.
	 */
	customState?:
		| CustomStateDefinition<
				CustomStateHandlers,
				GlobalIntentHandlers & CustomIntentHandlers
		  >
		| undefined;
	/** HTML validation attributes for fields (required, minLength, pattern, etc.). */
	constraint?: Record<string, ValidationAttributes> | undefined;
	/**
	 * Schema-specific validation options (e.g., Zod's errorMap).
	 * The available options depend on the schema library configured in `configureForms`.
	 */
	schemaOptions?: InferOptions<Schema>;
	/**
	 * Determines when validation should run for the first time on a field.
	 * Overrides the default configured through `configureForms()` if provided.
	 *
	 * @default Inherits from `configureForms()`, or "onSubmit" if not configured
	 */
	shouldValidate?: 'onSubmit' | 'onBlur' | 'onInput' | undefined;
	/**
	 * Determines when validation should run again after the field has been validated once.
	 * Overrides the default configured through `configureForms()` if provided.
	 *
	 * @default Inherits from `configureForms()`, or same as shouldValidate
	 */
	shouldRevalidate?: 'onSubmit' | 'onBlur' | 'onInput' | undefined;
	/** Error handling callback triggered when validation errors occur. By default, it focuses the first invalid field. */
	onError?: ErrorHandler<NoInfer<ErrorShape>> | undefined;
	/** Input event handler for custom input event logic. */
	onInput?: InputHandler | undefined;
	/** Blur event handler for custom focus handling logic. */
	onBlur?: BlurHandler | undefined;
	/** Custom validation handler. Can be skipped when a schema is passed as the first argument, or combined with schema validation to customize errors. */
	onValidate?:
		| ValidateHandler<
				ErrorShape,
				Value,
				InferOutput<Schema>,
				SchemaErrorShape,
				| FormIntent<
						FormShape,
						DefaultIntentHandlers & GlobalIntentHandlers & CustomIntentHandlers
				  >
				| undefined
		  >
		| undefined;
} & Pick<ParseSubmissionOptions, 'allowMissingItems'>;

/**
 * The object returned by `useForm()`, containing form-level metadata,
 * typed field metadata, and the intent dispatcher for programmatic updates.
 */
export type FormHandle<
	FormShape extends Record<string, any>,
	ErrorShape,
	CustomFormMetadata extends Record<string, unknown> = {},
	CustomFieldMetadata extends Record<string, unknown> = {},
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	CustomState extends Record<string, unknown> = {},
> = {
	/** Form-level metadata and helpers. */
	form: FormMetadata<
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		CustomState
	>;
	/** Field metadata mapped from the form shape. */
	fields: Fieldset<FormShape, ErrorShape, CustomFieldMetadata>;
	/** Intent dispatcher for validate, reset, insert, remove, reorder, and update actions. */
	intent: IntentDispatcher<FormShape, CustomIntentHandlers>;
};

export type SatisfyComponentProps<
	ElementType extends React.ElementType,
	CustomProps extends React.ComponentPropsWithoutRef<ElementType>,
> = CustomProps;

export interface FormInputEvent extends React.FormEvent<HTMLFormElement> {
	currentTarget: EventTarget & HTMLFormElement;
	target: EventTarget &
		(
			| HTMLInputElement
			| HTMLSelectElement
			| HTMLTextAreaElement
			| HTMLFieldSetElement
		);
}

export interface FormFocusEvent extends React.FormEvent<HTMLFormElement> {
	currentTarget: EventTarget & HTMLFormElement;
	relatedTarget: EventTarget | null;
	target: EventTarget &
		(
			| HTMLInputElement
			| HTMLSelectElement
			| HTMLTextAreaElement
			| HTMLFieldSetElement
		);
}

export type InputHandler = (event: FormInputEvent) => void;

export type BlurHandler = (event: FormFocusEvent) => void;

export type SubmitHandler<
	FormShape extends Record<string, any> = Record<string, any>,
	ErrorShape = any,
	Value = undefined,
> = (
	event: React.FormEvent<HTMLFormElement>,
	ctx: SubmitContext<FormShape, ErrorShape, Value>,
) => void | Promise<void>;

/**
 * Infer the base error shape from a FormsConfig.
 *
 * **Example:**
 * ```ts
 * const { config } = configureForms({ isError: shape<{ message: string }>() });
 * type ErrorShape = InferBaseErrorShape<typeof config>; // { message: string }
 * ```
 */
export type InferBaseErrorShape<Config> =
	Config extends FormsConfig<infer ErrorShape, any, any, any, any, any, any>
		? ErrorShape
		: string;

/**
 * Infer the custom form metadata extension from a FormsConfig.
 * Use this to compose with FormMetadata, FieldMetadata, or Fieldset types.
 *
 * **Example:**
 * ```ts
 * const { config } = configureForms({
 *   extendFormMetadata: (meta) => ({ customProp: meta.id })
 * });
 * type MyFormMetadata = FormMetadata<
 *   InferBaseErrorShape<typeof config>,
 *   InferCustomFormMetadata<typeof config>,
 *   InferCustomFieldMetadata<typeof config>
 * >;
 * ```
 */
export type InferCustomFormMetadata<Config> =
	Config extends FormsConfig<
		any,
		any,
		any,
		infer CustomFormMetadata,
		any,
		any,
		any
	>
		? CustomFormMetadata
		: {};

/**
 * Infer the custom field metadata extension from a FormsConfig.
 * Use this to compose with FieldMetadata or Fieldset types.
 *
 * **Example:**
 * ```ts
 * const { config } = configureForms({
 *   extendFieldMetadata: (meta) => ({ inputProps: { name: meta.name } })
 * });
 * type MyFieldMetadata<T> = FieldMetadata<T, InferBaseErrorShape<typeof config>, InferCustomFieldMetadata<typeof config>>;
 * type MyFieldset<T> = Fieldset<T, InferBaseErrorShape<typeof config>, InferCustomFieldMetadata<typeof config>>;
 * ```
 */
export type InferCustomFieldMetadata<Config> =
	Config extends FormsConfig<
		any,
		any,
		any,
		any,
		infer CustomFieldMetadata,
		any,
		any
	>
		? CustomFieldMetadata
		: {};

/**
 * Infer the configured custom-state shape from a FormsConfig.
 */
export type InferCustomState<Config> =
	Config extends FormsConfig<
		any,
		any,
		any,
		any,
		any,
		any,
		infer CustomStateHandlers
	>
		? FormCustomState<CustomStateHandlers>
		: {};

type BaseFieldsetProps = RequireKey<
	Omit<React.ComponentPropsWithoutRef<'fieldset'>, 'children' | 'defaultValue'>,
	'name'
> & {
	/**
	 * Renders a hidden `<fieldset>` base control with nested hidden `<input>` elements
	 * derived from `defaultValue`.
	 */
	type: 'fieldset';
	/**
	 * Structured default value used to render nested hidden inputs.
	 */
	defaultValue: unknown;
};

type BaseSelectProps = RequireKey<
	Omit<React.ComponentPropsWithoutRef<'select'>, 'children' | 'value'>,
	'name' | 'defaultValue'
> & {
	/**
	 * Renders a hidden `<select>` base control.
	 */
	type: 'select';
};

type BaseTextareaProps = RequireKey<
	Omit<React.ComponentPropsWithoutRef<'textarea'>, 'children' | 'value'>,
	'name' | 'defaultValue'
> & {
	/**
	 * Renders a hidden `<textarea>` base control.
	 */
	type: 'textarea';
};

type BaseCheckedInputProps = RequireKey<
	Omit<
		React.ComponentPropsWithoutRef<'input'>,
		'children' | 'type' | 'checked'
	>,
	'name' | 'defaultChecked'
> & {
	/**
	 * Renders a hidden checkbox or radio base control.
	 */
	type: 'checkbox' | 'radio';
};

type BaseFileInputProps = RequireKey<
	Omit<
		React.ComponentPropsWithoutRef<'input'>,
		'children' | 'type' | 'value' | 'checked'
	>,
	'name'
> & {
	/**
	 * Renders a hidden `<input type="file">` base control.
	 */
	type: 'file';
};

type BaseInputProps = RequireKey<
	Omit<
		React.ComponentPropsWithoutRef<'input'>,
		'children' | 'type' | 'value' | 'checked'
	>,
	'name' | 'defaultValue'
> & {
	/**
	 * Renders a hidden `<input type="...">` base control.
	 */
	type?:
		| 'color'
		| 'date'
		| 'datetime-local'
		| 'email'
		| 'hidden'
		| 'month'
		| 'number'
		| 'password'
		| 'range'
		| 'search'
		| 'tel'
		| 'text'
		| 'time'
		| 'url'
		| 'week';
};

export type BaseControlProps =
	| BaseFieldsetProps
	| BaseSelectProps
	| BaseTextareaProps
	| BaseCheckedInputProps
	| BaseFileInputProps
	| BaseInputProps;
