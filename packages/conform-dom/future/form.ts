/**
 * PROTOTYPE: a framework-free form core, extracted from `useConform`.
 * See experiments/view-layer-owned-state-plan.md.
 *
 * Rules:
 * 1. The view layer owns the state. Methods that need it take it, and changes
 *    come back as actions that `updateState` applies.
 * 2. Options come from `createForm`, as an object or a getter.
 * 3. Only event handlers and `updateInputs` touch the page. Everything else is
 *    plain calculation that can run during a render or on the server.
 */
import {
	type CustomSerialize,
	type FormError,
	type FormValue,
	type ParseSubmissionOptions,
	type Serialize,
	type SubmissionResult,
	type ValidationAttributes,
	DEFAULT_INTENT_NAME,
	deepEqual,
	defaultSerialize,
	dispatchInternalUpdateEvent,
	getFormData,
	isFieldElement,
	normalizeFormError,
	parseSubmission,
	report,
	requestIntent,
	requestSubmit,
} from './base';
import type { StandardSchemaV1 } from './standard-schema';
import type {
	ApplyStatus,
	CustomStateDefinition,
	CustomStateHandler,
	DefaultValue,
	ErrorHandler,
	BaseFieldMetadata,
	BaseFormMetadata,
	DefaultIntentHandlers,
	DefineConditionalField,
	FormAction,
	FormContext,
	FormCustomState,
	FormIntent,
	FormMetadata,
	FormState,
	InferFormShape,
	InferOptions,
	InferOutput,
	IntentDispatcher,
	IntentHandler,
	MaybePromise,
	SubmitContext,
	UnknownIntent,
	ValidateContext,
	ValidateHandler,
	ValidateResult,
} from './types';
import {
	applyIntent,
	defaultIntentHandlers,
	mergeIntentHandlers,
	parseIntent,
	resolveIntent,
	serializeIntent,
} from './intent';
import {
	getApplyStatus,
	getFormMetadata,
	initializeState as initializeFormState,
	isTouched,
	mergeCustomStateHandlers,
	updateState as updateFormState,
} from './state';
import {
	createIntentDispatcher,
	focusFirstInvalidField,
	resetFormValue,
	updateFormValue,
} from './dom';
import {
	isStandardSchemaV1,
	resolveDefaultValue,
	resolveSerialize,
	resolveValidateResult,
	validateStandardSchemaV1,
} from './util';

// Static reset key for consistent hydration during Next.js prerendering
// See: https://nextjs.org/docs/messages/next-prerender-current-time-client
export const INITIAL_KEY = 'INITIAL_KEY';

type ValidationTiming = 'onSubmit' | 'onBlur' | 'onInput';

/** Options for one form, named as in `useForm` */
export type CreateFormOptions<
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
	/** Used for field ids when the form element isn't available, e.g. on the server */
	id?: string | undefined;
	/** Server-side submission result for form state synchronization. */
	lastResult?: SubmissionResult<ErrorShape> | null | undefined;
	/**
	 * Initial form values. Can be a partial object matching your form structure or
	 * URL search parameters.
	 */
	defaultValue?: DefaultValue<FormShape> | URLSearchParams | undefined;
	/**
	 * Validated with `validateSchema` from `configureForms`; a Standard Schema by default.
	 * The schema also types the fields (its input) and the submitted value (its output).
	 */
	schema?: Schema | undefined;
	/**
	 * Schema-specific validation options (e.g., Zod's errorMap).
	 * The available options depend on the schema library configured in `configureForms`.
	 */
	schemaOptions?: InferOptions<Schema>;
	/**
	 * Override serialization for specific fields on this form and delegate the rest
	 * to the configured global serializer.
	 */
	serialize?: CustomSerialize | undefined;
	/** Custom intent handlers available only to this form instance. */
	intents?: CustomIntentHandlers | undefined;
	/** Custom state available only to this form instance. */
	customState?:
		| CustomStateDefinition<
				CustomStateHandlers,
				GlobalIntentHandlers & CustomIntentHandlers
		  >
		| undefined;
	/** HTML validation attributes for fields (required, minLength, pattern, etc.). */
	constraint?: Record<string, ValidationAttributes> | undefined;
	/**
	 * Determines when validation should run for the first time on a field.
	 * Overrides the default configured through `configureForms()` if provided.
	 *
	 * @default Inherits from `configureForms()`, or "onSubmit" if not configured
	 */
	shouldValidate?: ValidationTiming | undefined;
	/**
	 * Determines when validation should run again after the field has been validated once.
	 * Overrides the default configured through `configureForms()` if provided.
	 *
	 * @default Inherits from `configureForms()`, or same as shouldValidate
	 */
	shouldRevalidate?: ValidationTiming | undefined;
	/** Error handling callback triggered when validation errors occur. By default, it focuses the first invalid field. */
	onError?: ErrorHandler<NoInfer<ErrorShape>> | undefined;
	/** Custom validation handler. Can be skipped when a schema is passed, or combined with schema validation to customize errors. */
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

/** Defaults shared by every form created through `configureForms(config).createForm` */
export type FormsConfig<
	BaseErrorShape = any,
	BaseSchema = StandardSchemaV1,
	SchemaErrorShape = string[],
	CustomFormMetadata extends Record<string, unknown> = {},
	CustomFieldMetadata extends Record<string, unknown> = {},
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, BaseErrorShape>
	> = {},
> = {
	/**
	 * The name of the submit button field that indicates the submission intent.
	 * @default "__intent__"
	 */
	intentName?: string | undefined;
	/** A custom serializer for converting form values. */
	serialize?: CustomSerialize | undefined;
	/** Intent handlers available to every form created by this factory. */
	intents?: CustomIntentHandlers | undefined;
	/** Custom state available to every form created by this factory. */
	customState?:
		| CustomStateDefinition<CustomStateHandlers, CustomIntentHandlers>
		| undefined;
	/**
	 * Determines when validation should run for the first time on a field.
	 * @default "onSubmit"
	 */
	shouldValidate?: ValidationTiming | undefined;
	/**
	 * Determines when validation should run again after the field has been validated once.
	 * @default Same as shouldValidate
	 */
	shouldRevalidate?: ValidationTiming | undefined;
	/**
	 * A type guard for the schemas `validateSchema` accepts. A `schema` option
	 * it rejects throws before validation.
	 * @default Checks for a Standard Schema, unless `validateSchema` is provided
	 */
	isSchema?: ((schema: unknown) => schema is BaseSchema) | undefined;
	/**
	 * Validates a schema against form payload.
	 * @default Standard Schema validation
	 */
	validateSchema?:
		| (<Schema extends BaseSchema>(
				schema: Schema,
				payload: Record<string, FormValue>,
				options?: InferOptions<Schema>,
		  ) => MaybePromise<{
				error: FormError<SchemaErrorShape> | null;
				value?: InferOutput<Schema>;
		  }>)
		| undefined;
	/** A type guard function to specify the shape of error objects, e.g. `shape<string>()`. */
	isError?: ((error: unknown) => error is BaseErrorShape) | undefined;
	/** Extracts HTML validation constraints from a schema. */
	getConstraints?:
		| (<Schema extends BaseSchema>(
				schema: Schema,
		  ) => Record<string, ValidationAttributes> | undefined)
		| undefined;
	/** Extends form metadata with custom properties. */
	extendFormMetadata?:
		| (<ErrorShape extends BaseErrorShape>(
				metadata: BaseFormMetadata<
					ErrorShape,
					FormCustomState<CustomStateHandlers>
				>,
		  ) => CustomFormMetadata)
		| undefined;
	/**
	 * Extends field metadata with custom properties.
	 * Use `when` for properties that depend on the field shape.
	 */
	extendFieldMetadata?:
		| (<FieldShape, ErrorShape extends BaseErrorShape>(
				metadata: BaseFieldMetadata<FieldShape, ErrorShape>,
				ctx: {
					form: BaseFormMetadata<
						ErrorShape,
						FormCustomState<CustomStateHandlers>
					>;
					when: DefineConditionalField;
				},
		  ) => CustomFieldMetadata)
		| undefined;
};

type ActionContext<ErrorShape, CustomState extends Record<string, unknown>> = {
	/** The reset key on screen when the submission this result answers was sent */
	submittedResetKey?: string | undefined;
	/** Applies the action with the handlers and default value of the options it was created with */
	apply(
		state: FormState<ErrorShape, CustomState>,
	): FormState<ErrorShape, CustomState>;
};

/** A change to the form state, created by the form and applied with `updateState` */
export type CoreFormAction<
	ErrorShape = string[],
	CustomState extends Record<string, unknown> = {},
> = FormAction<
	ErrorShape,
	UnknownIntent,
	ActionContext<ErrorShape, CustomState>
>;

export type FormInstance<
	FormShape extends Record<string, any> = Record<string, any>,
	ErrorShape = string[],
	Value = undefined,
	CustomFormMetadata extends Record<string, unknown> = {},
	CustomFieldMetadata extends Record<string, unknown> = {},
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	CustomState extends Record<string, unknown> = {},
	/** The options the form was created with. Methods that take `formOptions` accept the same. */
	Options = CreateFormOptions<FormShape, ErrorShape, Value>,
> = {
	initializeState(options?: {
		/** The state being replaced, e.g. when the form switches to other data */
		lastState?: FormState<ErrorShape, CustomState> | undefined;
		/** The options of the current render, e.g. from a render a view library hasn't committed yet */
		formOptions?: Options | undefined;
	}): FormState<ErrorShape, CustomState>;
	updateState(
		state: FormState<ErrorShape, CustomState>,
		action: CoreFormAction<ErrorShape, CustomState>,
	): FormState<ErrorShape, CustomState>;
	subscribe(
		listener: (action: CoreFormAction<ErrorShape, CustomState>) => void,
		options?: { signal?: AbortSignal | undefined },
	): () => void;
	handleSubmit(
		event: SubmitEvent,
	): SubmitContext<FormShape, ErrorShape, Value> | undefined;
	handleInput(event: Event, state: FormState<ErrorShape, CustomState>): void;
	handleBlur(event: Event, state: FormState<ErrorShape, CustomState>): void;
	handleResult(
		result: SubmissionResult<ErrorShape>,
		options?: { formOptions?: Options | undefined },
	): CoreFormAction<ErrorShape, CustomState> | undefined;
	updateInputs(state: FormState<ErrorShape, CustomState>): void;
	/**
	 * Reads errors, touched state, ids and default values for the form and its fields,
	 * extended by `extendFormMetadata` and `extendFieldMetadata` from `configureForms`.
	 * Safe to call while rendering and on the server.
	 */
	getFormMetadata(
		state: FormState<ErrorShape, CustomState>,
		options?: { formOptions?: Options | undefined },
	): FormMetadata<
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		CustomState,
		FormShape
	>;
	/**
	 * Reads the metadata with more properties, e.g. event handlers a view library
	 * binds, and with these extensions instead of the ones from `configureForms`.
	 * The extensions see the extra properties, `extendFieldMetadata` as `ctx.form`.
	 */
	getFormMetadata<
		ExtraMetadata extends Record<string, unknown> = {},
		ExtendedFormMetadata extends Record<string, unknown> = {},
		ExtendedFieldMetadata extends Record<string, unknown> = {},
	>(
		state: FormState<ErrorShape, CustomState>,
		options: MetadataExtensions<
			ErrorShape,
			CustomState,
			ExtraMetadata,
			ExtendedFormMetadata,
			ExtendedFieldMetadata
		> & { formOptions?: Options | undefined },
	): FormMetadata<
		ErrorShape,
		ExtraMetadata & ExtendedFormMetadata,
		ExtendedFieldMetadata,
		CustomState,
		FormShape
	>;
	/** Submits an intent, e.g. `form.intent.insert({ name: 'tasks' })` */
	intent: IntentDispatcher<FormShape, CustomIntentHandlers>;
};

/** Extra properties and extensions for one `getFormMetadata` call */
export type MetadataExtensions<
	ErrorShape,
	CustomState extends Record<string, unknown>,
	ExtraMetadata extends Record<string, unknown>,
	ExtendedFormMetadata extends Record<string, unknown>,
	ExtendedFieldMetadata extends Record<string, unknown>,
> = {
	extraMetadata?: ExtraMetadata | undefined;
	extendFormMetadata?:
		| ((
				metadata: BaseFormMetadata<ErrorShape, CustomState> & ExtraMetadata,
		  ) => ExtendedFormMetadata)
		| undefined;
	extendFieldMetadata?:
		| (<FieldShape>(
				metadata: BaseFieldMetadata<FieldShape, ErrorShape>,
				ctx: {
					form: BaseFormMetadata<ErrorShape, CustomState> & ExtraMetadata;
					when: DefineConditionalField;
				},
		  ) => ExtendedFieldMetadata)
		| undefined;
};

/** What the form gives `onValidate`; the resolved options add the rest of its context */
type ValidationInput = {
	payload: Record<string, FormValue>;
	intent: UnknownIntent | undefined;
	formData: FormData;
	formElement: HTMLFormElement;
	submitter: HTMLElement | null;
};

/**
 * One form's options combined with the config, as the form reads them. The
 * schema and `onValidate` become `validate`, which knows their types.
 */
type ResolvedFormOptions<
	ErrorShape,
	Value,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	>,
> = {
	id: string | undefined;
	lastResult: SubmissionResult<ErrorShape> | null | undefined;
	defaultValue: Record<string, FormValue> | URLSearchParams | null | undefined;
	allowMissingItems: ParseSubmissionOptions['allowMissingItems'];
	intentName: string;
	serialize: Serialize;
	intentHandlers: Record<string, IntentHandler<any, any>>;
	customStateHandlers: CustomStateHandlers;
	shouldValidate: ValidationTiming;
	shouldRevalidate: ValidationTiming;
	constraint: Record<string, ValidationAttributes> | null;
	onError: ErrorHandler<ErrorShape>;
	/** Runs the schema and `onValidate`. Undefined when the form has neither. */
	validate:
		| ((
				input: ValidationInput,
		  ) => ReturnType<ValidateHandler<ErrorShape, Value>>)
		| undefined;
};

/**
 * The options `createForm` from `configureForms` takes. `onValidate` is required
 * when the schema's errors don't match the configured error shape, since it
 * decides the errors.
 */
export type ConfiguredFormOptions<
	Schema,
	ErrorShape,
	Value,
	BaseErrorShape,
	SchemaErrorShape,
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>>,
	GlobalIntentHandlers extends Record<string, IntentHandler<any, any>>,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	>,
> = CreateFormOptions<
	SchemaFormShape<Schema>,
	ErrorShape,
	Value,
	Schema,
	SchemaErrorShape,
	CustomIntentHandlers,
	GlobalIntentHandlers,
	CustomStateHandlers
> &
	([Schema] extends [undefined]
		? {}
		: SchemaErrorShape extends BaseErrorShape
			? {}
			: {
					onValidate: ValidateHandler<
						ErrorShape,
						Value,
						InferOutput<Schema>,
						SchemaErrorShape,
						| FormIntent<
								SchemaFormShape<Schema>,
								DefaultIntentHandlers &
									GlobalIntentHandlers &
									CustomIntentHandlers
						  >
						| undefined
					>;
				});

/** The fields' shape of a form with this schema, or any object without one */
type SchemaFormShape<Schema> = [Schema] extends [undefined]
	? Record<string, unknown>
	: InferFormShape<Schema>;

type FormElementInput =
	| HTMLFormElement
	| string
	| (() => HTMLFormElement | null);

type OptionsOrGetter<Options> = Options | (() => Options);

/** Combines the config with one form's options, as `useForm` did */
function createOptionsResolver<
	BaseErrorShape,
	BaseSchema,
	SchemaErrorShape,
	CustomFormMetadata extends Record<string, unknown>,
	CustomFieldMetadata extends Record<string, unknown>,
	GlobalIntentHandlers extends Record<string, IntentHandler<any, any>>,
	GlobalCustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, BaseErrorShape>
	>,
>(
	config: FormsConfig<
		BaseErrorShape,
		BaseSchema,
		SchemaErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		GlobalIntentHandlers,
		GlobalCustomStateHandlers
	>,
) {
	const intentName = config.intentName ?? DEFAULT_INTENT_NAME;
	const serialize = resolveSerialize(config.serialize, defaultSerialize);
	const intentHandlers = mergeIntentHandlers(
		defaultIntentHandlers,
		config.intents,
	);
	const shouldValidate = config.shouldValidate ?? 'onSubmit';
	const shouldRevalidate = config.shouldRevalidate ?? shouldValidate;
	const isSchema = config.isSchema;
	const constraints = new WeakMap<
		object,
		Record<string, ValidationAttributes> | undefined
	>();

	function getConstraint(schema: BaseSchema) {
		if (
			typeof schema !== 'object' ||
			schema === null ||
			!config.getConstraints
		) {
			return undefined;
		}

		if (!constraints.has(schema)) {
			constraints.set(schema, config.getConstraints(schema));
		}

		return constraints.get(schema);
	}

	function validateSchema<Schema extends BaseSchema>(
		schema: Schema,
		payload: Record<string, FormValue>,
		options: InferOptions<Schema> | undefined,
	): MaybePromise<{
		error: FormError<SchemaErrorShape> | null;
		value?: InferOutput<Schema> | undefined;
	}> {
		if (isSchema && !isSchema(schema)) {
			throw new Error(
				'The schema is not one `isSchema` from `configureForms` accepts.',
			);
		}

		if (config.validateSchema) {
			return config.validateSchema(schema, payload, options);
		}

		if (!isStandardSchemaV1(schema)) {
			throw new Error(
				'The schema is not a Standard Schema; Provide `validateSchema` through `configureForms` to use it.',
			);
		}

		// Without `validateSchema`, `SchemaErrorShape` is the default `string[]`
		// and `InferOutput` reads the Standard Schema output
		return validateStandardSchemaV1(schema, payload) as MaybePromise<{
			error: FormError<SchemaErrorShape> | null;
			value?: InferOutput<Schema> | undefined;
		}>;
	}

	return function resolve<
		FormShape extends Record<string, any>,
		ErrorShape,
		Value,
		Schema extends BaseSchema | undefined,
		CustomIntentHandlers extends Record<string, IntentHandler<any, any>>,
		CustomStateHandlers extends Record<
			string,
			CustomStateHandler<any, any, ErrorShape>
		>,
	>(
		options: CreateFormOptions<
			FormShape,
			ErrorShape,
			Value,
			Schema,
			SchemaErrorShape,
			CustomIntentHandlers,
			GlobalIntentHandlers,
			CustomStateHandlers
		>,
	): ResolvedFormOptions<
		ErrorShape,
		Value,
		GlobalCustomStateHandlers & CustomStateHandlers
	> {
		type Intent =
			| FormIntent<
					FormShape,
					DefaultIntentHandlers & GlobalIntentHandlers & CustomIntentHandlers
			  >
			| undefined;
		type Context = ValidateContext<
			InferOutput<Schema>,
			SchemaErrorShape,
			Intent
		>;
		type Result = ReturnType<ValidateHandler<ErrorShape, Value>>;

		const schema = options.schema;
		const onValidate = options.onValidate;

		function validateWithSchema(
			ctx: Context,
			schema: Schema & BaseSchema,
		): Result {
			const schemaResult = validateSchema<Schema & BaseSchema>(
				schema,
				ctx.payload,
				options.schemaOptions,
			);

			if (!onValidate) {
				// Without `onValidate`, `createForm` only accepts a schema whose
				// errors match the form's error shape, and its output is the value
				return schemaResult as MaybePromise<ValidateResult<ErrorShape, Value>>;
			}

			if (schemaResult instanceof Promise) {
				return schemaResult.then(() => {
					throw new Error(
						'The "onValidate" handler is not supported when used with asynchronous schema validation.',
					);
				});
			}

			// Pass the schema error and value on to `onValidate`
			if (schemaResult.error) {
				ctx.error = schemaResult.error;
			}

			const schemaValue: InferOutput<Schema> | undefined = schemaResult.value;

			ctx.schemaValue = schemaValue;

			const validateResult = resolveValidateResult(onValidate(ctx));
			// The schema output is the value unless `onValidate` returns one
			const value = schemaValue as Value | undefined;

			if (
				validateResult.syncResult &&
				typeof value !== 'undefined' &&
				typeof validateResult.syncResult.value === 'undefined'
			) {
				validateResult.syncResult = { ...validateResult.syncResult, value };
			}

			if (validateResult.asyncResult) {
				validateResult.asyncResult = validateResult.asyncResult.then((result) =>
					typeof value !== 'undefined' && typeof result.value === 'undefined'
						? { ...result, value }
						: result,
				);
			}

			if (validateResult.syncResult && validateResult.asyncResult) {
				return {
					result: validateResult.syncResult,
					pending: validateResult.asyncResult,
				};
			}

			return validateResult.syncResult ?? validateResult.asyncResult;
		}

		return {
			id: options.id,
			lastResult: options.lastResult,
			defaultValue: options.defaultValue,
			allowMissingItems: options.allowMissingItems,
			intentName,
			serialize: resolveSerialize(options.serialize, serialize),
			intentHandlers: mergeIntentHandlers(intentHandlers, options.intents),
			// The definitions only check the handlers' required intents; they are the handlers
			customStateHandlers: mergeCustomStateHandlers(
				config.customState,
				options.customState,
			) as GlobalCustomStateHandlers & CustomStateHandlers,
			shouldValidate: options.shouldValidate ?? shouldValidate,
			shouldRevalidate:
				options.shouldRevalidate ?? options.shouldValidate ?? shouldRevalidate,
			constraint:
				options.constraint ??
				(typeof schema === 'undefined' ? undefined : getConstraint(schema)) ??
				null,
			onError: options.onError ?? focusFirstInvalidField,
			validate:
				typeof schema === 'undefined' && !onValidate
					? undefined
					: (input) => {
							const ctx: Context = {
								...input,
								// Parsed with this form's intent handlers
								intent: input.intent as Intent,
								error: { formErrors: null, fieldErrors: {} },
								schemaValue: undefined,
							};

							if (typeof schema === 'undefined') {
								return onValidate?.(ctx);
							}

							return validateWithSchema(ctx, schema);
						},
		};
	};
}

function isFormControl(
	target: EventTarget | null,
): target is
	| HTMLInputElement
	| HTMLSelectElement
	| HTMLTextAreaElement
	| HTMLFieldSetElement {
	return (
		(isFieldElement(target) || target instanceof HTMLFieldSetElement) &&
		target.name !== ''
	);
}

/**
 * Creates `createForm` with defaults shared by every form, e.g. a schema
 * library's `validateSchema` and `getConstraints`.
 */
export function configureForms<
	BaseErrorShape = any,
	BaseSchema = StandardSchemaV1,
	SchemaErrorShape = string[],
	CustomFormMetadata extends Record<string, unknown> = {},
	CustomFieldMetadata extends Record<string, unknown> = {},
	GlobalIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	GlobalCustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, BaseErrorShape>
	> = {},
>(
	config: FormsConfig<
		BaseErrorShape,
		BaseSchema,
		SchemaErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		GlobalIntentHandlers,
		GlobalCustomStateHandlers
	> = {},
) {
	const resolve = createOptionsResolver(config);
	const intentName = config.intentName ?? DEFAULT_INTENT_NAME;

	/**
	 * Connects a form element to Conform. The view layer keeps the state:
	 * `initializeState()` creates it and `updateState()` applies the actions
	 * `subscribe()` sends.
	 *
	 * With a `schema`, the fields and the submitted value are typed from it.
	 * `onValidate` is required when the schema's errors don't match the
	 * configured error shape. Without one, type the fields when reading them,
	 * e.g. `getFieldset<{ email: string }>()`.
	 */
	// One signature, unlike `useForm`'s overloads: with overloads, TypeScript
	// typed the callbacks inside an inline options getter from the wrong one
	function createForm<
		Schema extends BaseSchema | undefined = undefined,
		ErrorShape extends BaseErrorShape = [Schema] extends [undefined]
			? BaseErrorShape
			: SchemaErrorShape extends BaseErrorShape
				? SchemaErrorShape
				: BaseErrorShape,
		Value = InferOutput<Schema>,
		CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
		CustomStateHandlers extends Record<
			string,
			CustomStateHandler<any, any, ErrorShape>
		> = {},
	>(
		formElement: FormElementInput,
		formOptions: OptionsOrGetter<
			ConfiguredFormOptions<
				Schema,
				ErrorShape,
				Value,
				BaseErrorShape,
				SchemaErrorShape,
				CustomIntentHandlers,
				GlobalIntentHandlers,
				CustomStateHandlers
			>
		>,
	): FormInstance<
		SchemaFormShape<Schema>,
		ErrorShape,
		Value,
		CustomFormMetadata,
		CustomFieldMetadata,
		GlobalIntentHandlers & CustomIntentHandlers,
		FormCustomState<GlobalCustomStateHandlers & CustomStateHandlers>,
		ConfiguredFormOptions<
			Schema,
			ErrorShape,
			Value,
			BaseErrorShape,
			SchemaErrorShape,
			CustomIntentHandlers,
			GlobalIntentHandlers,
			CustomStateHandlers
		>
	> {
		return createFormInstance(
			(options) =>
				resolve<
					SchemaFormShape<Schema>,
					ErrorShape,
					Value,
					Schema,
					CustomIntentHandlers,
					CustomStateHandlers
				>(options),
			config,
			formElement,
			formOptions,
		);
	}

	return {
		/** The name of the submit button field that carries the intent */
		intentName,
		/**
		 * Submits intents to a form, for code without the form instance.
		 * With one, use `form.intent`.
		 */
		createIntentDispatcher<
			FormShape extends Record<string, any> = Record<string, any>,
			IntentHandlers extends Record<string, IntentHandler<any, any>> = {},
		>(
			formElement: HTMLFormElement | (() => HTMLFormElement | null),
		): IntentDispatcher<FormShape, GlobalIntentHandlers & IntentHandlers> {
			return createIntentDispatcher(formElement, intentName);
		},
		createForm,
	};
}

const defaultConfig = configureForms();

/**
 * Connects a form element to Conform. The view layer keeps the state:
 * `initializeState()` creates it and `updateState()` applies the actions
 * `subscribe()` sends.
 *
 * With a `schema` option, the fields and the submitted value are typed from it.
 */
export const createForm = defaultConfig.createForm;

function createFormInstance<
	FormShape extends Record<string, any>,
	ErrorShape,
	Value,
	CustomFormMetadata extends Record<string, unknown>,
	CustomFieldMetadata extends Record<string, unknown>,
	IntentHandlers extends Record<string, IntentHandler<any, any>>,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	>,
	FormOptions extends object,
>(
	resolve: (
		options: FormOptions,
	) => ResolvedFormOptions<ErrorShape, Value, CustomStateHandlers>,
	extensions: MetadataExtensions<
		ErrorShape,
		FormCustomState<CustomStateHandlers>,
		{},
		CustomFormMetadata,
		CustomFieldMetadata
	>,
	formElement: FormElementInput,
	formOptions: OptionsOrGetter<FormOptions>,
): FormInstance<
	FormShape,
	ErrorShape,
	Value,
	CustomFormMetadata,
	CustomFieldMetadata,
	IntentHandlers,
	FormCustomState<CustomStateHandlers>,
	FormOptions
> {
	type CustomState = FormCustomState<CustomStateHandlers>;
	type Action = CoreFormAction<ErrorShape, CustomState>;
	type Options = ResolvedFormOptions<ErrorShape, Value, CustomStateHandlers>;

	// Nothing here touches the DOM, so the form can be created on the server
	const getForm = (): HTMLFormElement | null => {
		if (typeof formElement === 'function') {
			return formElement();
		}

		if (typeof formElement === 'string') {
			return typeof document === 'undefined'
				? null
				: document.forms.namedItem(formElement);
		}

		return formElement;
	};
	// Forms read their options on every event: resolve each options object once.
	// A getter returns a new object when the options change.
	const resolved = new WeakMap<FormOptions, Options>();
	const resolveOptions = (options: FormOptions): Options => {
		let result = resolved.get(options);

		if (!result) {
			result = resolve(options);
			resolved.set(options, result);
		}

		return result;
	};
	const getOptions = (): Options =>
		resolveOptions(
			typeof formOptions === 'function' ? formOptions() : formOptions,
		);
	const listeners = new Set<(action: Action) => void>();
	// The intent of each result `handleResult` created an action for, keyed by its error,
	// so `updateInputs` can call `onError` once the error is on the page
	const resultIntents = new WeakMap<object, UnknownIntent>();
	// The answer `handleResult` gave for each result
	const answers = new WeakMap<object, Action | undefined>();

	// Bookkeeping. Written in event handlers and in `updateInputs`. The one exception
	// is `handleResult` clearing the pending submission, which may run during a render
	// (12.2, option 2); its per-result cache keeps a redone render consistent.
	// Bumped whenever the form values change (user input, intents and resets),
	// so a result for an earlier submission can be recognized as outdated.
	let valueVersion = 0;
	// The value version and reset key when the latest request was sent to the server
	let pendingVersion: number | null = null;
	let pendingResetKey: string | undefined;
	// A value set by an intent that isn't on the page yet
	let pendingValue: Record<string, FormValue> | undefined;
	let lastAsyncResult: {
		result: SubmissionResult<ErrorShape>;
		resolvedValue: Value | undefined;
	} | null = null;
	let abortController: AbortController | null = null;
	// What `updateInputs` last applied
	let applied: {
		resetKey: string;
		targetValue: Record<string, unknown> | null;
		serverError: unknown;
	} | null = null;
	let stopListening: (() => void) | null = null;

	/**
	 * Updates the state with a result, using the handlers of the options it was
	 * created with. A reset goes back to the result's target value, or the
	 * default value of those options.
	 */
	function applyResult(
		state: FormState<ErrorShape, CustomState>,
		action: Pick<Action, 'type' | 'intent' | 'result'>,
		options: Options,
		status: ApplyStatus,
		resetKey?: string,
	): FormState<ErrorShape, CustomState> {
		return updateFormState<ErrorShape, CustomStateHandlers>(state, {
			...action,
			ctx: {
				intentHandlers: options.intentHandlers,
				customStateHandlers: options.customStateHandlers,
				status,
				reset() {
					return initializeFormState<ErrorShape, CustomStateHandlers>({
						defaultValue: resolveDefaultValue(
							action.result.targetValue ?? options.defaultValue,
							options.intentName,
							options.allowMissingItems,
						),
						resetKey,
						customStateHandlers: options.customStateHandlers,
						lastCustomState: state.customState,
						result: action.result,
					});
				},
			},
		});
	}

	function createAction(
		type: 'client' | 'client:async' | 'server',
		result: SubmissionResult<ErrorShape>,
		options: Options,
		extra?: Pick<ActionContext<ErrorShape, CustomState>, 'submittedResetKey'>,
	): Action {
		const normalizedResult = !result.error
			? result
			: { ...result, error: normalizeFormError(result.error) };
		const intent = parseIntent(result.submission.intent, {
			handlers: options.intentHandlers,
		});

		if (!intent) {
			throw new Error(
				`Invalid form intent found in the submission result; Received intent: ${result.submission.intent}`,
			);
		}

		const finalResult =
			type === 'client'
				? applyIntent(normalizedResult, intent, {
						handlers: options.intentHandlers,
					})
				: normalizedResult;
		const status = getApplyStatus(
			normalizedResult.targetValue,
			finalResult.targetValue,
		);
		const action = { type, intent, result: finalResult };

		return {
			...action,
			ctx: {
				...extra,
				apply: (state) => applyResult(state, action, options, status),
			},
		};
	}

	function emit(action: Action) {
		for (const listener of listeners) {
			listener(action);
		}
	}

	/**
	 * Creates an action and sends it to subscribers, for results that arrive in
	 * event handlers or async work. Page updates happen right away, as on main.
	 */
	function dispatch(
		type: 'client' | 'client:async' | 'server',
		result: SubmissionResult<ErrorShape>,
	): SubmissionResult<ErrorShape> {
		const options = getOptions();
		const action = createAction(type, result, options);
		const formElement = getForm();
		const shouldNotifyFormUpdate =
			// Server results can replace values too. The async client phase only
			// resolves validation for the target applied by the initial client phase.
			type !== 'client:async' &&
			(action.result.reset || typeof action.result.targetValue !== 'undefined');

		if (type === 'client' && shouldNotifyFormUpdate) {
			valueVersion++;
			// Until the new value is on the page, submit it instead of what the
			// inputs hold. Set before `emit`: a subscriber that updates the page
			// right away calls `updateInputs`, which clears it.
			pendingValue =
				action.result.targetValue ??
				resolveDefaultValue(
					options.defaultValue,
					options.intentName,
					options.allowMissingItems,
				);
		}

		if (formElement && shouldNotifyFormUpdate) {
			dispatchInternalUpdateEvent(formElement);
		}

		emit(action);

		if (formElement && action.result.error) {
			options.onError?.({
				formElement,
				error: action.result.error,
				intent: action.intent,
			});
		}

		return action.result;
	}

	function validateOn(
		timing: 'onInput' | 'onBlur',
		event: Event,
		state: FormState<ErrorShape, CustomState>,
	) {
		const target = event.target;
		const form = getForm();

		if (!isFormControl(target) || !form || target.form !== form) {
			return;
		}

		const options = getOptions();

		if (
			isTouched(state, target.name)
				? options.shouldRevalidate === timing
				: options.shouldValidate === timing
		) {
			requestIntent(
				form,
				options.intentName,
				serializeIntent({ type: 'validate', args: [target.name] }),
			);
		}
	}

	function createContext(
		state: FormState<ErrorShape, CustomState>,
		options: Options = getOptions(),
	) {
		return {
			formId:
				options.id ??
				(typeof formElement === 'string' ? formElement : getForm()?.id) ??
				'',
			intentName: options.intentName,
			state,
			serialize: options.serialize,
			constraint: options.constraint ?? null,
		} satisfies FormContext<ErrorShape, CustomState>;
	}

	return {
		initializeState({ lastState, formOptions } = {}) {
			const options = formOptions ? resolveOptions(formOptions) : getOptions();
			const defaultValue = resolveDefaultValue(
				options.defaultValue,
				options.intentName,
				options.allowMissingItems,
			);

			if (lastState) {
				// Start over with other data. Custom state goes through its `reset` handlers.
				return initializeFormState<ErrorShape, CustomStateHandlers>({
					defaultValue,
					customStateHandlers: options.customStateHandlers,
					lastCustomState: lastState.customState,
				});
			}

			let state = initializeFormState<ErrorShape, CustomStateHandlers>({
				defaultValue,
				customStateHandlers: options.customStateHandlers,
				resetKey: INITIAL_KEY,
			});
			const lastResult = options.lastResult;

			if (lastResult) {
				// Applied here, so `handleResult` has nothing to add for it
				answers.set(lastResult, undefined);

				const intent = parseIntent(lastResult.submission.intent, {
					handlers: options.intentHandlers,
				});

				if (intent) {
					const result = applyIntent(lastResult, intent, {
						handlers: options.intentHandlers,
					});

					state = applyResult(
						state,
						{ type: 'initialize', intent, result },
						options,
						getApplyStatus(lastResult.targetValue, result.targetValue),
						INITIAL_KEY,
					);
				}
			}

			return state;
		},

		updateState(state, action) {
			// The result answers a submission sent before the form started over (12.6)
			if (
				typeof action.ctx.submittedResetKey !== 'undefined' &&
				state.resetKey !== action.ctx.submittedResetKey
			) {
				return state;
			}

			return action.ctx.apply(state);
		},

		subscribe(listener, { signal } = {}) {
			if (signal?.aborted) {
				return () => {};
			}

			listeners.add(listener);

			if (!stopListening) {
				const handleInput = (event: Event) => {
					const target = event.target;

					if (
						// Listening in the capture phase means no handler has run yet, so a
						// prevented event can only be one Conform dispatched for its own update
						!event.defaultPrevented &&
						isFormControl(target) &&
						target.form === getForm()
					) {
						valueVersion++;
					}
				};

				document.addEventListener('input', handleInput, true);
				stopListening = () =>
					document.removeEventListener('input', handleInput, true);
			}

			const unsubscribe = () => {
				if (!listeners.delete(listener) || listeners.size > 0) {
					return;
				}

				// Nobody could receive the result of pending async validation anymore
				stopListening?.();
				stopListening = null;
				abortController?.abort('The form has no subscribers');
				abortController = null;
			};

			signal?.addEventListener('abort', unsubscribe, { once: true });

			return unsubscribe;
		},

		handleSubmit(event) {
			const currentAbortController = new AbortController();
			const formElement = event.target as HTMLFormElement;

			try {
				// Cancel the previous async validation, if any
				abortController?.abort('A new submission is made');
				abortController = currentAbortController;

				const options = getOptions();
				let result: SubmissionResult<ErrorShape> | undefined;
				let resolvedValue: Value | undefined;

				const formData = getFormData(formElement, event.submitter);
				const submission = parseSubmission(formData, {
					intentName: options.intentName,
					allowMissingItems: options.allowMissingItems,
				});
				const intent = parseIntent(submission.intent, {
					handlers: options.intentHandlers,
				});

				// Patch missing fields in the submission object
				const fieldNames = new Set(submission.fields);

				for (const element of formElement.elements) {
					if (isFieldElement(element) && element.name) {
						fieldNames.add(element.name);
					}
				}

				if (fieldNames.size !== submission.fields.length) {
					submission.fields = Array.from(fieldNames);
				}

				// Override the submission value if a value set by an intent isn't on the page yet
				if (pendingValue !== undefined) {
					submission.payload = pendingValue;
				}

				const asyncResultToResume = lastAsyncResult;

				// Clear the last async result so it won't affect the next submission
				lastAsyncResult = null;

				if (
					asyncResultToResume &&
					// Only default submission will be re-submitted after async validation
					intent?.type === 'submit' &&
					// Ensure the submission payload is the same as the one being validated
					deepEqual(
						submission.payload,
						asyncResultToResume.result.submission.payload,
					)
				) {
					result = asyncResultToResume.result;
					resolvedValue = asyncResultToResume.resolvedValue;
				} else {
					const value = resolveIntent(submission, {
						handlers: options.intentHandlers,
						intent,
						allowMissingItems: options.allowMissingItems,
					});
					const submissionResult = report<ErrorShape>(submission, {
						keepFiles: true,
						targetValue: value,
					});
					const validateResult =
						// Skip validation on form reset
						value !== undefined
							? options.validate?.({
									payload: value,
									intent,
									formElement,
									submitter: event.submitter,
									formData,
								})
							: { error: null };
					const { syncResult, asyncResult } =
						resolveValidateResult(validateResult);

					if (typeof syncResult !== 'undefined') {
						submissionResult.error = syncResult.error;
						resolvedValue = syncResult.value as Value | undefined;
					}

					if (typeof asyncResult !== 'undefined') {
						asyncResult.then(({ error, value }) => {
							if (currentAbortController.signal.aborted) {
								return;
							}

							submissionResult.error = error;
							dispatch('client:async', submissionResult);

							// If the form is meant to be submitted and there is no error
							if (
								submissionResult.error === null &&
								intent?.type === 'submit'
							) {
								// Keep track of the validated payload and resume submission on the next task.
								// Calling requestSubmit() directly from the async callback, or from a
								// microtask, can still be ignored before the native submission lifecycle
								// has fully settled.
								setTimeout(() => {
									if (currentAbortController.signal.aborted) {
										return;
									}

									lastAsyncResult = {
										resolvedValue: value as Value | undefined,
										result: submissionResult,
									};
									requestSubmit(formElement, event.submitter);
								}, 0);
							}
						});
					}

					const clientResult = dispatch('client', submissionResult);

					if (
						// If client validation happens
						(typeof syncResult !== 'undefined' ||
							typeof asyncResult !== 'undefined') &&
						// Either the form is not meant to be submitted (i.e. intent is present) or there is an error / pending validation.
						// A staged result can report no errors while its pending result is still unknown.
						(intent?.type !== 'submit' ||
							clientResult.error !== null ||
							typeof asyncResult !== 'undefined')
					) {
						event.preventDefault();
					}

					result = clientResult;
				}

				const submittedVersion = valueVersion;

				// We might not prevent form submission if server validation is required
				if (!event.defaultPrevented) {
					pendingVersion = submittedVersion;
					pendingResetKey = applied?.resetKey;
				}

				// But the submit context is returned only if there is no intent
				if (event.defaultPrevented || intent?.type !== 'submit') {
					return undefined;
				}

				const submittedResult = result;

				return {
					formData,
					get value(): Value {
						if (typeof resolvedValue === 'undefined') {
							throw new Error(
								'`value` is not available; Please make sure you have included the value in the `onValidate` result.',
							);
						}

						return resolvedValue;
					},
					update(updateOptions) {
						if (
							!currentAbortController.signal.aborted &&
							// Ignore the result if the form changed after the submission
							submittedVersion === valueVersion
						) {
							dispatch(
								'server',
								report(submittedResult.submission, {
									error: updateOptions.error,
									targetValue: updateOptions.targetValue,
									reset: updateOptions.reset,
									keepFiles: true,
								}),
							);
						}
					},
				};
			} catch (error) {
				// Don't let the browser fall back to a native submission, which would
				// navigate away and lose what the user entered
				event.preventDefault();
				throw error;
			}
		},

		handleInput(event, state) {
			validateOn('onInput', event, state);
		},

		handleBlur(event, state) {
			validateOn('onBlur', event, state);
		},

		handleResult(result, { formOptions } = {}) {
			// Asking again about the same result gives the same answer, e.g. when a
			// view layer redoes a render it threw away (StrictMode, interrupted transitions)
			if (answers.has(result)) {
				return answers.get(result);
			}

			const submittedVersion = pendingVersion;
			const submittedResetKey = pendingResetKey;

			// Treat the result as the answer to the latest submission, if any, so a later
			// result that doesn't answer a new submission is applied, e.g. an autosave
			// submitted without `handleSubmit` (12.2, option 2)
			pendingVersion = null;
			pendingResetKey = undefined;

			// The form changed after the submission this result answers
			const action =
				submittedVersion !== null && submittedVersion !== valueVersion
					? undefined
					: createAction(
							'server',
							result,
							formOptions ? resolveOptions(formOptions) : getOptions(),
							submittedVersion !== null ? { submittedResetKey } : undefined,
						);

			answers.set(result, action);

			if (action?.result.error) {
				// Read by `updateInputs` once the error is on the page
				resultIntents.set(action.result.error, action.intent);
			}

			return action;
		},

		updateInputs(state) {
			const previous = applied ?? {
				resetKey: state.resetKey,
				targetValue: null,
				serverError: state.serverError,
			};
			const isFirstCall = applied === null;
			const formElement = getForm();
			const options = getOptions();
			const resetChanged = state.resetKey !== previous.resetKey;
			const targetChanged = state.targetValue !== previous.targetValue;

			applied = {
				resetKey: state.resetKey,
				targetValue: state.targetValue,
				serverError: state.serverError,
			};

			if (resetChanged) {
				// The form started over: results for earlier submissions are outdated
				valueVersion++;
			}

			if (resetChanged || targetChanged) {
				pendingValue = undefined;

				// Nothing has been drafted yet on the first call, e.g. an initial result with a target value
				if (formElement && !isFirstCall) {
					// Tell fieldset controls their values were replaced. For changes from
					// an event handler, which told them already, this is a repeat they ignore.
					dispatchInternalUpdateEvent(formElement);
				}
			}

			if (formElement && resetChanged) {
				resetFormValue(formElement, state.defaultValue, options.serialize);
			}

			if (targetChanged && state.targetValue) {
				if (!formElement) {
					// eslint-disable-next-line no-console
					console.error('Failed to update form value; No form element found');
				} else {
					updateFormValue(formElement, state.targetValue, options.serialize);
				}
			}

			const serverError = state.serverError;

			if (
				formElement &&
				serverError &&
				serverError !== previous.serverError &&
				resultIntents.has(serverError)
			) {
				const intent = resultIntents.get(serverError);

				resultIntents.delete(serverError);
				options.onError?.({ formElement, error: serverError, intent });
			}
		},

		getFormMetadata: readFormMetadata,

		intent: createIntentDispatcher<FormShape, IntentHandlers>(
			getForm,
			() => getOptions().intentName,
		),
	};

	function readFormMetadata(
		state: FormState<ErrorShape, CustomState>,
		options?: { formOptions?: FormOptions | undefined },
	): FormMetadata<
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		CustomState,
		FormShape
	>;
	function readFormMetadata<
		ExtraMetadata extends Record<string, unknown>,
		ExtendedFormMetadata extends Record<string, unknown>,
		ExtendedFieldMetadata extends Record<string, unknown>,
	>(
		state: FormState<ErrorShape, CustomState>,
		options: MetadataExtensions<
			ErrorShape,
			CustomState,
			ExtraMetadata,
			ExtendedFormMetadata,
			ExtendedFieldMetadata
		> & { formOptions?: FormOptions | undefined },
	): FormMetadata<
		ErrorShape,
		ExtraMetadata & ExtendedFormMetadata,
		ExtendedFieldMetadata,
		CustomState,
		FormShape
	>;
	function readFormMetadata<
		ExtraMetadata extends Record<string, unknown>,
		ExtendedFormMetadata extends Record<string, unknown>,
		ExtendedFieldMetadata extends Record<string, unknown>,
	>(
		state: FormState<ErrorShape, CustomState>,
		options: Partial<
			MetadataExtensions<
				ErrorShape,
				CustomState,
				ExtraMetadata,
				ExtendedFormMetadata,
				ExtendedFieldMetadata
			>
		> & { formOptions?: FormOptions | undefined } = {},
	) {
		const context = createContext(
			state,
			options.formOptions ? resolveOptions(options.formOptions) : getOptions(),
		);

		// Extensions passed here replace the configured ones
		if (
			'extraMetadata' in options ||
			'extendFormMetadata' in options ||
			'extendFieldMetadata' in options
		) {
			return getFormMetadata<
				ErrorShape,
				ExtendedFormMetadata,
				ExtendedFieldMetadata,
				CustomState,
				ExtraMetadata,
				FormShape
			>(context, options);
		}

		return getFormMetadata<
			ErrorShape,
			CustomFormMetadata,
			CustomFieldMetadata,
			CustomState,
			{},
			FormShape
		>(context, extensions);
	}
}
