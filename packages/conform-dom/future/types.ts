import type {
	FieldName,
	FormError,
	FormValue,
	Serialize,
	Submission,
	SubmissionResult,
	ValidationAttributes,
} from './base';
import type { StandardSchemaV1 } from './standard-schema';

export type Prettify<T> = {
	[K in keyof T]: T[K];
} & {};

export type DefaultControlValue = string | string[] | File | File[] | FileList;

export type Control<
	Value = DefaultControlValue,
	DefaultValue = Value,
	Payload = unknown,
> = {
	/**
	 * Current string value derived from the control payload.
	 */
	value: string | undefined;
	/**
	 * Checked state derived from the control payload.
	 */
	checked: boolean | undefined;
	/**
	 * Current string array derived from the control payload.
	 */
	options: string[] | undefined;
	/**
	 * Current file array derived from the control payload.
	 */
	files: File[] | undefined;
	/**
	 * The rendered payload used as the source for base control(s).
	 *
	 * For simple native controls, this mirrors `defaultValue` / `defaultChecked`.
	 * For structural controls (i.e. `<fieldset>`), this is the latest payload
	 * snapshot that drives which hidden inputs are rendered.
	 */
	defaultValue: DefaultValue | null | undefined;
	/**
	 * Current payload snapshot derived from the registered base control(s).
	 *
	 * For structural controls (i.e. `<fieldset>`), this is reconstructed from
	 * descendant fields under the registered fieldset name.
	 */
	payload: Payload | null | undefined;
	/**
	 * Registers the base control element.
	 *
	 * Accepts `<input>`, `<select>`, `<textarea>`, `<fieldset>`,
	 * or a collection of checkbox / radio inputs with the same name.
	 */
	register: (
		element:
			| HTMLInputElement
			| HTMLSelectElement
			| HTMLTextAreaElement
			| HTMLFieldSetElement
			| HTMLCollectionOf<HTMLInputElement>
			| NodeListOf<HTMLInputElement>
			| null
			| undefined,
	) => void;
	/**
	 * Programmatically updates the input value and emits
	 * both [change](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/change_event) and
	 * [input](https://developer.mozilla.org/en-US/docs/Web/API/Element/input_event) events.
	 */
	change: (value: Value | null) => void;
	/**
	 * Emits [focus](https://developer.mozilla.org/en-US/docs/Web/API/Element/focus_event) and
	 * [focusin](https://developer.mozilla.org/en-US/docs/Web/API/Element/focusin_event) events.
	 *
	 * This does not move the actual keyboard focus to the input.
	 * Use [HTMLElement.focus()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLElement/focus)
	 * if you want to move focus to the input.
	 */
	focus: () => void;
	/**
	 * Emits [blur](https://developer.mozilla.org/en-US/docs/Web/API/Element/blur_event) and
	 * [focusout](https://developer.mozilla.org/en-US/docs/Web/API/Element/focusout_event) events.
	 *
	 * This does not move the actual keyboard focus away from the input.
	 */
	blur: () => void;
};

export type StandardControlOptions<
	Value extends DefaultControlValue = DefaultControlValue,
> = {
	/**
	 * The initial value of the base control.
	 */
	defaultValue?: Value | null | undefined;
	/**
	 * A callback function that is triggered when the base control is focused.
	 * Use this to delegate focus to a custom input.
	 */
	onFocus?: () => void;
};

export type CheckedControlOptions = {
	/**
	 * Whether the base control should be checked by default.
	 */
	defaultChecked?: boolean | undefined;
	/**
	 * The value of a checkbox or radio control when checked.
	 */
	value?: string;
	/**
	 * A callback function that is triggered when the base control is focused.
	 * Use this to delegate focus to a custom input.
	 */
	onFocus?: () => void;
};

export type CustomControlOptions<Value = unknown, DefaultValue = Value> = {
	/**
	 * Initial value used to seed the control.
	 * For structural controls, this is the payload used to render hidden inputs.
	 */
	defaultValue?: DefaultValue | null | undefined;
	/**
	 * Payload parser applied to the current payload snapshot.
	 *
	 * Use this to coerce unknown DOM-derived data into a typed shape.
	 * Any thrown error is surfaced to the caller.
	 */
	parse: (payload: unknown) => Value | null;
	/**
	 * Optional serializer to convert the parsed payload back to a form value for populating the base control(s).
	 */
	serialize?: (value: Value) => FormValue;
	/**
	 * A callback function that is triggered when the base control is focused.
	 * Use this to delegate focus to a custom input.
	 */
	onFocus?: () => void;
};

export type ControlOptions =
	| StandardControlOptions
	| CheckedControlOptions
	| CustomControlOptions;

export type DefaultValue<Shape> =
	| null
	| undefined
	| (Shape extends Record<string, any>
			? { [Key in keyof Shape]?: DefaultValue<Shape[Key]> }
			: Shape extends Array<infer Item>
				? Array<DefaultValue<Item>>
				: Shape extends File | File[]
					? never // We don't support setting default value for file inputs yet
					: Shape extends string | null | undefined
						? Shape
						: Shape | string);

export type FormState<
	ErrorShape = any,
	CustomState extends Record<string, unknown> = {},
> = {
	/** Unique identifier that changes on form reset to trigger reset side effects */
	resetKey: string;
	/** Initial form values */
	defaultValue: Record<string, unknown>;
	/** Form values that will be synced to the DOM  */
	targetValue: Record<string, unknown> | null;
	/** Form values from server actions, or submitted values when no server intent exists */
	serverValue: Record<string, unknown> | null;
	/** Validation errors from server-side processing */
	serverError: FormError<ErrorShape> | null;
	/** Validation errors from client-side validation */
	clientError: FormError<ErrorShape> | null;
	/** Array of field names that have been touched (validated) */
	touchedFields: string[];
	/** Mapping of array field names to their item keys for React list rendering */
	listKeys: Record<string, string[]>;
	/** Current custom state for the form */
	customState: CustomState;
};

export type FormAction<
	ErrorShape = any,
	Intent extends UnknownIntent = UnknownIntent,
	Context = {},
> = {
	type: 'initialize' | 'server' | 'client' | 'client:async';
	intent: Intent;
	result: SubmissionResult<ErrorShape>;
	ctx: Context;
};

/**
 * Augment this interface to customize schema type inference for your schema library.
 *
 * **Example:**
 * ```ts
 * import type { ZodTypeAny, input, output } from 'zod';
 * import type { ZodSchemaOptions } from '@conform-to/zod/v3/future';
 *
 * declare module '@conform-to/react/future' {
 *   interface CustomSchemaTypes<Schema> {
 *     input: Schema extends ZodTypeAny ? input<Schema> : never;
 *     output: Schema extends ZodTypeAny ? output<Schema> : never;
 *     options: Schema extends ZodTypeAny ? ZodSchemaOptions : never;
 *   }
 * }
 * ```
 *
 * Augmenting `@conform-to/dom/future` works the same.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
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
 * Infer schema input type.
 * For StandardSchemaV1 schemas (zod, valibot, etc.), uses StandardSchemaV1.InferInput.
 * For other schemas, uses CustomSchemaTypes if augmented.
 */
export type InferInput<Schema> = Schema extends StandardSchemaV1
	? StandardSchemaV1.InferInput<Schema>
	: CustomSchemaTypes<Schema> extends { input: infer T }
		? T
		: Record<string, any>;

/** The fields' shape: the schema input if it's an object, or any object otherwise */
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

export type RequireKey<T, K extends keyof T> = Prettify<
	Omit<T, K> & {
		[P in K]-?: Exclude<T[P], undefined>;
	}
>;

/**
 * Marker type for conditional field metadata properties.
 * Used to indicate that a property should only be present when FieldShape matches a condition.
 */
export type ConditionalFieldMetadata<T, Condition> = T & {
	'~condition': Condition;
};

/**
 * Check if T is a FieldName type by checking if '~shape' is a known key.
 * Plain strings don't have '~shape' in their keyof, but FieldName<T> does.
 */
type IsFieldName<T> = '~shape' extends keyof T ? true : false;

/**
 * Transforms a single value, restoring FieldName<unknown> to FieldName<FieldShape>.
 */
type RestoreFieldShapeValue<T, FieldShape> =
	T extends ConditionalFieldMetadata<infer Inner, infer Condition>
		? FieldShape extends Condition
			? Inner
			: never
		: IsFieldName<T> extends true
			? FieldName<FieldShape>
			: T;

/**
 * Restores FieldShape-dependent types that were inferred as `unknown`.
 * This is needed because TypeScript infers generic return types with unresolved type parameters.
 * Also handles conditional field metadata by checking if FieldShape extends the condition.
 *
 * Transforms up to 2 levels deep to handle cases like `textFieldProps.name`.
 */
export type RestoreFieldShape<T, FieldShape> = {
	[K in keyof T]: RestoreFieldShapeValue<T[K], FieldShape> extends infer V
		? V extends Record<string, unknown>
			? { [P in keyof V]: RestoreFieldShapeValue<V[P], FieldShape> }
			: V
		: never;
};

/**
 * Type guard function for conditional field metadata.
 * Used to specify when a custom field metadata property should be available.
 */
export type FieldShapeGuard<Condition> = (shape: unknown) => shape is Condition;

/**
 * Function type for creating conditional field metadata based on shape constraints.
 */
export type DefineConditionalField = <FieldShape, ErrorShape, Metadata>(
	metadata: BaseFieldMetadata<unknown, ErrorShape>,
	shape: FieldShapeGuard<FieldShape>,
	fn: (metadata: BaseFieldMetadata<FieldShape, ErrorShape>) => Metadata,
) => ConditionalFieldMetadata<Metadata, FieldShape>;

/**
 * Extract the condition type from a FieldShapeGuard.
 */
export type ExtractFieldCondition<T> =
	T extends FieldShapeGuard<infer C> ? C : never;

/**
 * Extract conditions from a record of field shape guards.
 */
export type ExtractFieldConditions<
	T extends Record<string, FieldShapeGuard<any>>,
> = {
	[K in keyof T]: ExtractFieldCondition<T[K]>;
};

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
	/** Serializer used to derive field defaults and sync values for this form. */
	serialize: Serialize;
	/** HTML validation attributes for fields */
	constraint: Record<string, ValidationAttributes> | null;
}

export type UnknownIntent = {
	type: string;
	payload: unknown;
};

export type TransportIntent = {
	type: string;
	args: unknown[];
};

export type UnknownArgs<Args extends any[]> = {
	[Key in keyof Args]: unknown;
};

export interface TypedIntentDefinition {
	readonly FormShape: unknown;
	readonly Result: unknown;
	dispatch(...args: any[]): this['Result'];
}

export type IntentDefinition =
	| ((...args: any[]) => void)
	| TypedIntentDefinition;

export type ExtractDispatchSignature<
	Intent extends IntentDefinition,
	FormShape extends Record<string, any>,
	Result,
> = Intent extends (...args: any[]) => void
	? Result extends void
		? Intent
		: (...args: Parameters<Intent>) => Result
	: Intent extends TypedIntentDefinition
		? ({
				readonly FormShape: FormShape;
				readonly Result: Result;
			} & Intent)['dispatch']
		: never;

export type IntentPayload<
	Intent extends IntentDefinition,
	FormShape extends Record<string, any> = Record<string, any>,
> =
	Parameters<ExtractDispatchSignature<Intent, FormShape, void>> extends []
		? undefined
		: Parameters<ExtractDispatchSignature<Intent, FormShape, void>>[0];

export type NormalizeIntentType<T> = T extends IntentDefinition
	? T
	: (payload: T) => void;

export type ApplyStatus = 'applied' | 'reverted' | 'modified';

export type IntentDispatch<
	Intent extends IntentDefinition,
	FormShape extends Record<string, any> = Record<string, any>,
> = ExtractDispatchSignature<NormalizeIntentType<Intent>, FormShape, void> & {
	serialize: ExtractDispatchSignature<
		NormalizeIntentType<Intent>,
		FormShape,
		string
	>;
};

export type IntentHandlerPayload<
	Dispatch extends IntentDefinition,
	Payload,
	FormShape extends Record<string, any>,
> = [Payload] extends [never]
	? IntentPayload<NormalizeIntentType<Dispatch>, FormShape>
	: Payload;

export type SubmitIntent = (value?: string) => void;

type ResetIntentOptions<FormShape> = {
	defaultValue?: DefaultValue<
		FormShape extends Record<string, any> ? FormShape : never
	>;
};

export interface ResetIntent extends TypedIntentDefinition {
	dispatch(options?: ResetIntentOptions<this['FormShape']>): this['Result'];
}

export type ValidateIntent = (name?: string) => void;

type UpdateIntentOptions<FormShape, FieldShape> =
	| {
			name?: undefined;
			index?: undefined;
			value: DefaultValue<NoInfer<FormShape>>;
	  }
	| {
			name: FieldName<FieldShape>;
			index?: undefined;
			value: DefaultValue<NoInfer<FieldShape>>;
	  }
	| {
			name: FieldName<
				FieldShape extends Array<any> | null | undefined ? FieldShape : never
			>;
			index: number;
			value: unknown extends NoInfer<FieldShape>
				? unknown
				: NonNullable<NoInfer<FieldShape>> extends Array<infer ItemShape>
					? DefaultValue<ItemShape>
					: never;
	  }
	| {
			name: FieldName<FieldShape> | undefined;
			index?: undefined;
			value: unknown extends NoInfer<FieldShape> ? unknown : never;
	  };

export interface UpdateIntent extends TypedIntentDefinition {
	dispatch<FieldShape = unknown>(
		options: UpdateIntentOptions<this['FormShape'], FieldShape>,
	): this['Result'];
}

export interface InsertIntent extends TypedIntentDefinition {
	dispatch<FieldShape extends Array<any> | null | undefined>(options: {
		name: FieldName<FieldShape>;
		index?: number;
		defaultValue?: NonNullable<NoInfer<FieldShape>> extends Array<
			infer ItemShape
		>
			? DefaultValue<ItemShape>
			: never;
		from?: string;
		onInvalid?: 'revert';
	}): this['Result'];
}

export interface RemoveIntent extends TypedIntentDefinition {
	dispatch<FieldShape extends Array<any> | null | undefined>(options: {
		name: FieldName<FieldShape>;
		index: number;
		onInvalid?: 'revert' | 'insert';
		defaultValue?: NonNullable<NoInfer<FieldShape>> extends Array<
			infer ItemShape
		>
			? DefaultValue<ItemShape>
			: never;
	}): this['Result'];
}

export type ReorderIntent = (options: {
	name: FieldName<Array<any>>;
	from: number;
	to: number;
}) => void;

export type DefaultIntentHandlers = {
	submit: IntentHandler<SubmitIntent>;
	reset: IntentHandler<ResetIntent>;
	validate: IntentHandler<ValidateIntent>;
	update: IntentHandler<UpdateIntent>;
	insert: IntentHandler<InsertIntent>;
	remove: IntentHandler<RemoveIntent>;
	reorder: IntentHandler<ReorderIntent>;
};

export type IntentDispatcher<
	FormShape extends Record<string, any>,
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
> = {
	[Type in keyof (DefaultIntentHandlers &
		([CustomIntentHandlers] extends [never]
			? {}
			: CustomIntentHandlers))]: (DefaultIntentHandlers &
		([CustomIntentHandlers] extends [never]
			? {}
			: CustomIntentHandlers))[Type] extends IntentHandler<infer Dispatch, any>
		? IntentDispatch<Dispatch, FormShape>
		: never;
};

export type FormIntent<
	FormShape extends Record<string, any>,
	Handlers extends Record<string, IntentHandler<any, any>>,
> = {
	[K in keyof ([Handlers] extends [never] ? {} : Handlers)]: ([
		Handlers,
	] extends [never]
		? {}
		: Handlers)[K] extends IntentHandler<infer Dispatch, infer Payload>
		? {
				type: K & string;
				payload: IntentHandlerPayload<Dispatch, Payload, FormShape>;
			}
		: never;
}[keyof ([Handlers] extends [never] ? {} : Handlers)];

export type IntentHandler<
	Dispatch extends IntentDefinition = (payload: any) => void,
	Payload = never,
> = {
	parse<FormShape extends Record<string, any>>(
		...args: Parameters<IntentDispatch<Dispatch, FormShape>>
	): IntentHandlerPayload<Dispatch, Payload, FormShape>;
	resolve?<FormShape extends Record<string, any>>(ctx: {
		value: Record<string, FormValue>;
		payload: IntentHandlerPayload<Dispatch, Payload, FormShape>;
	}): Record<string, FormValue> | undefined;
	apply?<FormShape extends Record<string, any>, ErrorShape>(ctx: {
		result: SubmissionResult<ErrorShape>;
		payload: IntentHandlerPayload<Dispatch, Payload, FormShape>;
	}): SubmissionResult<ErrorShape>;
	touch?<FormShape extends Record<string, any>>(ctx: {
		name: string;
		payload: IntentHandlerPayload<Dispatch, Payload, FormShape>;
	}): boolean;
	move?<FormShape extends Record<string, any>>(ctx: {
		name: string;
		status: ApplyStatus;
		targetValue: Record<string, FormValue> | undefined;
		payload: IntentHandlerPayload<Dispatch, Payload, FormShape>;
	}): string | null;
};

export type CustomStateHandler<
	State,
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	ErrorShape = any,
> = {
	initialize(): State;
	reset?:
		| boolean
		| ((
				state: State,
				ctx: { result: SubmissionResult<ErrorShape> | undefined },
		  ) => State);
	handleIntent?(
		state: State,
		ctx: {
			intent: FormIntent<any, DefaultIntentHandlers & CustomIntentHandlers>;
			submission: Submission;
		},
	): State;
	handleResult?(
		state: State,
		ctx: {
			intent: FormIntent<any, DefaultIntentHandlers & CustomIntentHandlers>;
			result: SubmissionResult<ErrorShape>;
			phase: 'client' | 'server';
		},
	): State;
};

export type FormCustomState<
	Handlers extends Record<string, CustomStateHandler<any, any, any>>,
> = {
	[Key in keyof Handlers]: Handlers[Key] extends CustomStateHandler<
		infer State,
		any,
		any
	>
		? State
		: never;
};

export type CustomStateDefinition<
	CustomStateHandlers extends Record<string, CustomStateHandler<any, any, any>>,
	IntentHandlers extends Record<string, IntentHandler<any, any>>,
> = {
	[Key in keyof CustomStateHandlers]: CustomStateHandlers[Key] extends CustomStateHandler<
		any,
		infer RequiredIntents,
		any
	>
		? Exclude<keyof RequiredIntents, keyof IntentHandlers> extends never
			? RequiredIntents extends Pick<
					IntentHandlers,
					Extract<keyof RequiredIntents, keyof IntentHandlers>
				>
				? CustomStateHandlers[Key]
				: never
			: never
		: never;
};

type BaseCombine<
	T,
	K extends PropertyKey = T extends unknown ? keyof T : never,
> = T extends unknown ? T & Partial<Record<Exclude<K, keyof T>, never>> : never;

export type Combine<T> = {
	[K in keyof BaseCombine<T>]: BaseCombine<T>[K];
};

/** Field metadata object containing field state, validation attributes, and nested field access methods. */
export type FieldMetadata<
	FieldShape,
	ErrorShape = any,
	CustomFieldMetadata extends Record<string, unknown> = {},
> = Readonly<
	Prettify<
		ValidationAttributes & {
			/** Unique key for React list rendering (for array fields). */
			key: string | undefined;
			/** The field name path exactly as provided. */
			name: FieldName<FieldShape>;
			/** The field's unique identifier, automatically generated as {formId}-field-{fieldName}. */
			id: string;
			/** Auto-generated ID for associating field descriptions via aria-describedby. */
			descriptionId: string;
			/** Auto-generated ID for associating field errors via aria-describedby. */
			errorId: string;
			/** The form's unique identifier for associating field via the `form` attribute. */
			formId: string;
			/**
			 * The field's default value as a string.
			 *
			 * Returns an empty string `''` when:
			 * - No default value is set (field value is `null` or `undefined`)
			 * - The field value cannot be serialized to a string (e.g., objects or arrays)
			 */
			defaultValue: string;
			/**
			 * Default selected options for multi-select fields or checkbox group.
			 *
			 * Returns an empty array `[]` when:
			 * - No default options are set (field value is `null` or `undefined`)
			 * - The field value cannot be serialized to a string array (e.g., nested objects or arrays of objects)
			 */
			defaultOptions: string[];
			/**
			 * Default checked state for checkbox inputs. Returns `true` if the field value is `'on'`.
			 *
			 * For radio buttons, compare the field's `defaultValue` with the radio button's value attribute instead.
			 */
			defaultChecked: boolean;
			/**
			 * The normalized default payload at this field path.
			 *
			 * This is useful for non-native field shapes that need to render a set of
			 * hidden inputs before user interaction.
			 */
			defaultPayload: unknown;
			/** Whether this field has been touched (through intent.validate() or the shouldValidate option). */
			touched: boolean;
			/** Whether this field currently has no validation errors. */
			valid: boolean;
			/** Validation error for this field. */
			errors: ErrorShape | undefined;
			/** Object containing validation errors for all touched subfields. */
			fieldErrors: Record<string, ErrorShape>;
			/** Boolean value for the `aria-invalid` attribute. Indicates whether the field has validation errors for screen readers. */
			ariaInvalid: boolean | undefined;
			/** String value for the `aria-describedby` attribute. Contains the errorId when invalid, undefined otherwise. Merge with descriptionId manually if needed (e.g. `${metadata.descriptionId} ${metadata.ariaDescribedBy}`). */
			ariaDescribedBy: string | undefined;
			/** Method to get nested fieldset for object fields under this field. */
			getFieldset<
				FieldsetShape = keyof NonNullable<FieldShape> extends never
					? unknown
					: FieldShape,
			>(): Fieldset<FieldsetShape, ErrorShape, CustomFieldMetadata>;
			/** Method to get array of fields for list/array fields under this field. */
			getFieldList<
				FieldItemShape = [FieldShape] extends [
					Array<infer ItemShape> | null | undefined,
				]
					? ItemShape
					: unknown,
			>(): Array<
				FieldMetadata<FieldItemShape, ErrorShape, CustomFieldMetadata>
			>;
		} & RestoreFieldShape<CustomFieldMetadata, FieldShape>
	>
>;

/**
 * Field metadata without custom extensions. This is the type received in `extendFieldMetadata`.
 * Equivalent to `FieldMetadata<FieldShape, ErrorShape, {}>`.
 */
export type BaseFieldMetadata<FieldShape, ErrorShape = any> = FieldMetadata<
	FieldShape,
	ErrorShape,
	{}
>;

/** Fieldset object containing all form fields as properties with their respective field metadata. */
export type Fieldset<
	FieldShape,
	ErrorShape = any,
	CustomFieldMetadata extends Record<string, unknown> = {},
> = {
	[Key in keyof Combine<FieldShape>]-?: FieldMetadata<
		Combine<FieldShape>[Key],
		ErrorShape,
		CustomFieldMetadata
	>;
};

/** Form-level metadata and state object containing validation status, errors, and field access methods. */
export type FormMetadata<
	ErrorShape = any,
	CustomFormMetadata extends Record<string, unknown> = {},
	CustomFieldMetadata extends Record<string, unknown> = {},
	CustomState extends Record<string, unknown> = {},
	FormShape = unknown,
> = Readonly<
	{
		/** Unique identifier that changes on form reset */
		key: string;
		/** The form's unique identifier. */
		id: string;
		/** The name of the submit button field that indicates the submission intent. */
		intentName: string;
		/** Auto-generated ID for associating form descriptions via aria-describedby. */
		descriptionId: string;
		/** Auto-generated ID for associating form errors via aria-describedby. */
		errorId: string;
		/** Whether any field in the form has been touched (through intent.validate() or the shouldValidate option). */
		touched: boolean;
		/** Whether the form currently has no validation errors. */
		valid: boolean;
		/** Form-level validation error, if any exists. */
		errors: ErrorShape | undefined;
		/** Object containing validation errors for all touched fields. */
		fieldErrors: Record<string, ErrorShape>;
		/** The form's initial default values. */
		defaultValue: Record<string, unknown>;
		/** Current custom state for the form. */
		customState: CustomState;
		/** Method to get metadata for a specific field by name. */
		getField<FieldShape>(
			name: FieldName<FieldShape>,
		): FieldMetadata<FieldShape, ErrorShape, CustomFieldMetadata>;
		/** Method to get a fieldset object for the form, or for nested object fields. */
		getFieldset(): Fieldset<
			keyof NonNullable<FormShape> extends never ? unknown : FormShape,
			ErrorShape,
			CustomFieldMetadata
		>;
		getFieldset<FieldShape>(
			name?: FieldName<FieldShape>,
		): Fieldset<
			keyof NonNullable<FieldShape> extends never ? unknown : FieldShape,
			ErrorShape,
			CustomFieldMetadata
		>;
		/** Method to get an array of field objects for array fields. */
		getFieldList<FieldShape>(
			name: FieldName<FieldShape>,
		): Array<
			FieldMetadata<
				[FieldShape] extends [Array<infer ItemShape> | null | undefined]
					? ItemShape
					: unknown,
				ErrorShape,
				CustomFieldMetadata
			>
		>;
	} & CustomFormMetadata
>;

/**
 * Form metadata without custom extensions. This is the type received in `extendFormMetadata`.
 * Equivalent to `FormMetadata<ErrorShape, {}, CustomFieldMetadata>`.
 */
export type BaseFormMetadata<
	ErrorShape = any,
	CustomState extends Record<string, unknown> = {},
> = FormMetadata<ErrorShape, {}, {}, CustomState>;

export type ValidateResult<ErrorShape, Value> =
	| FormError<ErrorShape>
	| null
	| {
			error: FormError<ErrorShape> | null;
			value?: Value;
	  };

export type StagedValidateResult<ErrorShape, Value> = {
	/** The validation result available immediately. */
	result: ValidateResult<ErrorShape, Value>;
	/** A complete validation result that replaces the immediate result when resolved. */
	pending: Promise<ValidateResult<ErrorShape, Value>>;
};

export type ValidateContext<
	SchemaValue,
	SchemaErrorShape,
	Intent extends UnknownIntent | undefined = UnknownIntent | undefined,
> = {
	/**
	 * The submitted values mapped by field name.
	 * Supports nested names like `user.email` and indexed names like `items[0].id`.
	 */
	payload: Record<string, FormValue>;
	/**
	 * Form error object. Initially empty, but populated with schema validation
	 * errors when a schema is provided and validation fails.
	 */
	error: FormError<SchemaErrorShape>;
	/**
	 * The submission intent derived from the button that triggered the form submission.
	 */
	intent: Intent;
	/**
	 * The raw FormData object of the submission.
	 */
	formData: FormData;
	/**
	 * Reference to the HTML form element that triggered the submission.
	 */
	formElement: HTMLFormElement;
	/**
	 * The specific element (button/input) that triggered the form submission.
	 */
	submitter: HTMLElement | null;
	/**
	 * The validated value from schema validation. Only defined when a schema is provided
	 * and the validation succeeds. Undefined if no schema is provided or validation fails.
	 */
	schemaValue: SchemaValue | undefined;
};

export type ValidateHandler<
	ErrorShape,
	Value,
	SchemaValue = undefined,
	SchemaErrorShape = ErrorShape,
	Intent extends UnknownIntent | undefined = UnknownIntent | undefined,
> = (
	ctx: ValidateContext<SchemaValue, SchemaErrorShape, Intent>,
) =>
	| ValidateResult<ErrorShape, Value>
	| Promise<ValidateResult<ErrorShape, Value>>
	| StagedValidateResult<ErrorShape, Value>
	| undefined;

export type ErrorContext<ErrorShape> = {
	formElement: HTMLFormElement;
	error: FormError<ErrorShape>;
	intent: UnknownIntent | undefined;
};

export type ErrorHandler<ErrorShape> = (ctx: ErrorContext<ErrorShape>) => void;

export type SubmitContext<
	FormShape extends Record<string, any> = Record<string, any>,
	ErrorShape = any,
	Value = undefined,
> = {
	formData: FormData;
	value: Value;
	update: (options: {
		error?: Partial<FormError<ErrorShape>> | null | undefined;
		targetValue?: FormShape | null | undefined;
		reset?: boolean | undefined;
	}) => void;
};

/**
 * Transform a type to make specific keys conditional based on FieldShape.
 * Keys in ConditionalKeys will only be present when FieldShape extends the specified type.
 * Uses ConditionalFieldMetadata wrapper that RestoreFieldShape will detect and evaluate.
 *
 * **Example:**
 * ```ts
 * type Result = MakeConditional<
 *   { textFieldProps: {...}, dateRangePickerProps: {...} },
 *   { dateRangePickerProps: { start: string; end: string } }
 * >;
 * // dateRangePickerProps is wrapped with ConditionalFieldMetadata
 * // and will only be present when FieldShape extends { start: string; end: string }
 * ```
 */
export type MakeConditional<
	T,
	ConditionalKeys extends Record<string, unknown>,
> = Omit<T, keyof ConditionalKeys> & {
	[K in keyof ConditionalKeys]: K extends keyof T
		? ConditionalFieldMetadata<T[K], ConditionalKeys[K]>
		: never;
};

export type MaybePromise<T> = T | Promise<T>;
