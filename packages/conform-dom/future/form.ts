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
	CustomStateHandler,
	ErrorHandler,
	BaseFieldMetadata,
	BaseFormMetadata,
	DefaultIntentHandlers,
	DefineConditionalField,
	FormAction,
	FormContext,
	FormCustomState,
	FormMetadata,
	FormState,
	IntentDispatcher,
	IntentHandler,
	MaybePromise,
	SubmitContext,
	UnknownIntent,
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
	ErrorShape = any,
	Value = undefined,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	> = {},
	Schema = unknown,
> = {
	/** Used for field ids when the form element isn't available, e.g. on the server */
	id?: string | undefined;
	defaultValue?: Record<string, FormValue> | URLSearchParams | null | undefined;
	lastResult?: SubmissionResult<ErrorShape> | null | undefined;
	/**
	 * Validated with `validateSchema` from `configureForms`; a Standard Schema by default.
	 * A Standard Schema also types the fields (its input) and the submitted value (its output).
	 */
	schema?: Schema | undefined;
	schemaOptions?: unknown;
	serialize?: CustomSerialize | undefined;
	allowMissingItems?: ParseSubmissionOptions['allowMissingItems'];
	intents?: Record<string, IntentHandler<any, any>> | undefined;
	customState?: CustomStateHandlers | undefined;
	constraint?: Record<string, ValidationAttributes> | null | undefined;
	shouldValidate?: ValidationTiming | undefined;
	shouldRevalidate?: ValidationTiming | undefined;
	onValidate?: ValidateHandler<ErrorShape, Value, any, any> | undefined;
	onError?: ErrorHandler<ErrorShape> | undefined;
};

/** The fields' shape: a Standard Schema's input, or any object otherwise */
export type InferFormShape<Schema> =
	Schema extends StandardSchemaV1<infer Input, any>
		? Input extends Record<string, any>
			? Input
			: Record<string, any>
		: Record<string, any>;

/** The submitted value: a Standard Schema's output, or `undefined` without a schema */
export type InferFormValue<Schema> =
	Schema extends StandardSchemaV1<any, infer Output> ? Output : undefined;

/** The error shape: `string[]` from a Standard Schema, or anything otherwise */
export type InferErrorShape<Schema> = Schema extends StandardSchemaV1
	? string[]
	: any;

/** Defaults shared by every form created through `configureForms(config).createForm` */
export type FormsConfig = {
	/** @default "__intent__" */
	intentName?: string | undefined;
	serialize?: CustomSerialize | undefined;
	intents?: Record<string, IntentHandler<any, any>> | undefined;
	customState?: Record<string, CustomStateHandler<any, any, any>> | undefined;
	/** @default "onSubmit" */
	shouldValidate?: ValidationTiming | undefined;
	/** @default Same as shouldValidate */
	shouldRevalidate?: ValidationTiming | undefined;
	/** @default Standard Schema validation */
	validateSchema?:
		| ((
				schema: any,
				payload: Record<string, FormValue>,
				options?: any,
		  ) => MaybePromise<{ error: FormError<any> | null; value?: unknown }>)
		| undefined;
	getConstraints?:
		| ((schema: any) => Record<string, ValidationAttributes> | undefined)
		| undefined;
};

type ActionContext = {
	intentHandlers: Record<string, IntentHandler<any, any>>;
	customStateHandlers:
		| Record<string, CustomStateHandler<any, any, any>>
		| undefined;
	status: ApplyStatus;
	/** The default value a reset goes back to, resolved with the options the action was created with */
	getResetValue: () => Record<string, unknown>;
	/** The reset key of the state a reset creates. Only set for the initial result. */
	resetKey?: string | undefined;
	/** The reset key on screen when the submission this result answers was sent */
	submittedResetKey?: string | undefined;
};

/** A change to the form state, created by the form and applied with `updateState` */
export type CoreFormAction<ErrorShape = any> = FormAction<
	ErrorShape,
	UnknownIntent,
	ActionContext
>;

export type FormInstance<
	ErrorShape = any,
	Value = undefined,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	> = {},
	FormShape extends Record<string, any> = Record<string, any>,
> = {
	initializeState(options?: {
		/** The state being replaced, e.g. when the form switches to other data */
		lastState?: FormState<ErrorShape, any> | undefined;
		formOptions?: CreateFormOptions<ErrorShape, Value, CustomStateHandlers>;
	}): FormState<ErrorShape, FormCustomState<CustomStateHandlers>>;
	updateState(
		state: FormState<ErrorShape, FormCustomState<CustomStateHandlers>>,
		action: CoreFormAction<ErrorShape>,
	): FormState<ErrorShape, FormCustomState<CustomStateHandlers>>;
	subscribe(
		listener: (action: CoreFormAction<ErrorShape>) => void,
		options?: { signal?: AbortSignal | undefined },
	): () => void;
	handleSubmit(
		event: SubmitEvent,
	): SubmitContext<FormShape, ErrorShape, Value> | undefined;
	handleInput(event: Event, state: FormState<ErrorShape, any>): void;
	handleBlur(event: Event, state: FormState<ErrorShape, any>): void;
	handleResult(
		result: SubmissionResult<ErrorShape>,
		options?: {
			formOptions?: CreateFormOptions<ErrorShape, Value, CustomStateHandlers>;
		},
	): CoreFormAction<ErrorShape> | undefined;
	updateInputs(state: FormState<ErrorShape, any>): void;
	/**
	 * Reads errors, touched state, ids and default values for the form and its fields.
	 * Safe to call while rendering and on the server.
	 */
	getFormMetadata<
		CustomFormMetadata extends Record<string, unknown> = {},
		CustomFieldMetadata extends Record<string, unknown> = {},
	>(
		state: FormState<ErrorShape, FormCustomState<CustomStateHandlers>>,
		options?: {
			formOptions?: CreateFormOptions<ErrorShape, Value, CustomStateHandlers>;
			extendFormMetadata?:
				| ((
						metadata: BaseFormMetadata<
							ErrorShape,
							FormCustomState<CustomStateHandlers>
						>,
				  ) => CustomFormMetadata)
				| undefined;
			extendFieldMetadata?:
				| (<FieldShape>(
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
		},
	): FormMetadata<
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		FormCustomState<CustomStateHandlers>,
		FormShape
	>;
	/** Submits an intent, e.g. `form.intent.insert({ name: 'tasks' })` */
	intent: IntentDispatcher<FormShape, DefaultIntentHandlers>;
};

/**
 * Combines the config with one form's options, as `useForm` did. Cached per
 * options object, since forms read their options on every event: a getter
 * returns a new object when the options change.
 */
function createOptionsResolver(config: FormsConfig) {
	const intentName = config.intentName ?? DEFAULT_INTENT_NAME;
	const serialize = resolveSerialize(config.serialize, defaultSerialize);
	const intentHandlers = mergeIntentHandlers(
		defaultIntentHandlers,
		config.intents,
	);
	const shouldValidate = config.shouldValidate ?? 'onSubmit';
	const shouldRevalidate = config.shouldRevalidate ?? shouldValidate;
	const validateSchema =
		config.validateSchema ??
		((schema: unknown, payload: Record<string, FormValue>) => {
			if (!isStandardSchemaV1(schema)) {
				throw new Error(
					'The schema is not a Standard Schema; Provide `validateSchema` through `configureForms` to use it.',
				);
			}

			return validateStandardSchemaV1(schema, payload);
		});
	const constraints = new WeakMap<
		object,
		Record<string, ValidationAttributes> | undefined
	>();
	const cache = new WeakMap<object, unknown>();

	function getConstraint(schema: unknown) {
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

	function resolve<Options extends CreateFormOptions<any, any, any>>(
		options: Options,
	) {
		const cached = cache.get(options);

		if (cached) {
			return cached as typeof resolved;
		}

		const schema = options.schema;
		const onValidate = options.onValidate;
		const resolved = {
			...options,
			intentName,
			serialize: resolveSerialize(options.serialize, serialize),
			intentHandlers: mergeIntentHandlers(intentHandlers, options.intents),
			customStateHandlers: mergeCustomStateHandlers(
				config.customState,
				options.customState,
			) as NonNullable<Options['customState']>,
			shouldValidate: options.shouldValidate ?? shouldValidate,
			shouldRevalidate:
				options.shouldRevalidate ?? options.shouldValidate ?? shouldRevalidate,
			constraint: options.constraint ?? getConstraint(schema) ?? null,
			onError: options.onError ?? focusFirstInvalidField,
			onValidate:
				typeof schema === 'undefined'
					? onValidate
					: (ctx: Parameters<NonNullable<typeof onValidate>>[0]) =>
							validateWithSchema(ctx, schema),
		};

		function validateWithSchema(
			ctx: Parameters<NonNullable<typeof onValidate>>[0],
			schema: unknown,
		) {
			const schemaResult = validateSchema(
				schema,
				ctx.payload,
				options.schemaOptions,
			);

			if (schemaResult instanceof Promise) {
				return schemaResult.then((resolvedResult) => {
					if (typeof onValidate === 'function') {
						throw new Error(
							'The "onValidate" handler is not supported when used with asynchronous schema validation.',
						);
					}

					return resolvedResult as ValidateResult<any, any>;
				});
			}

			if (!onValidate) {
				return schemaResult as ValidateResult<any, any>;
			}

			// Pass the schema error and value on to `onValidate`
			if (schemaResult.error) {
				ctx.error = schemaResult.error;
			}

			const schemaValue = schemaResult.value;

			ctx.schemaValue = schemaValue;

			const validateResult = resolveValidateResult(onValidate(ctx));

			if (
				validateResult.syncResult &&
				typeof schemaValue !== 'undefined' &&
				typeof validateResult.syncResult.value === 'undefined'
			) {
				validateResult.syncResult = {
					...validateResult.syncResult,
					value: schemaValue,
				};
			}

			if (validateResult.asyncResult) {
				validateResult.asyncResult = validateResult.asyncResult.then((result) =>
					typeof schemaValue !== 'undefined' &&
					typeof result.value === 'undefined'
						? { ...result, value: schemaValue }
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

		cache.set(options, resolved);

		return resolved;
	}

	return resolve;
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
export function configureForms(config: FormsConfig = {}) {
	const resolve = createOptionsResolver(config);
	const intentName = config.intentName ?? DEFAULT_INTENT_NAME;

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
		): IntentDispatcher<FormShape, DefaultIntentHandlers & IntentHandlers> {
			return createIntentDispatcher(formElement, intentName);
		},
		createForm<
			Schema = undefined,
			ErrorShape = InferErrorShape<Schema>,
			Value = InferFormValue<Schema>,
			CustomStateHandlers extends Record<
				string,
				CustomStateHandler<any, any, ErrorShape>
			> = {},
		>(
			formElement: HTMLFormElement | string | (() => HTMLFormElement | null),
			formOptions:
				| CreateFormOptions<ErrorShape, Value, CustomStateHandlers, Schema>
				| (() => CreateFormOptions<
						ErrorShape,
						Value,
						CustomStateHandlers,
						Schema
				  >),
		): FormInstance<
			ErrorShape,
			Value,
			CustomStateHandlers,
			InferFormShape<Schema>
		> {
			return createFormInstance(resolve, formElement, formOptions);
		},
	};
}

const defaultConfig = configureForms();

/**
 * Connects a form element to Conform. The view layer keeps the state:
 * `initializeState()` creates it and `updateState()` applies the actions
 * `subscribe()` sends.
 */
export function createForm<
	Schema = undefined,
	ErrorShape = InferErrorShape<Schema>,
	Value = InferFormValue<Schema>,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	> = {},
>(
	formElement: HTMLFormElement | string | (() => HTMLFormElement | null),
	formOptions:
		| CreateFormOptions<ErrorShape, Value, CustomStateHandlers, Schema>
		| (() => CreateFormOptions<ErrorShape, Value, CustomStateHandlers, Schema>),
): FormInstance<
	ErrorShape,
	Value,
	CustomStateHandlers,
	InferFormShape<Schema>
> {
	return defaultConfig.createForm(formElement, formOptions);
}

function createFormInstance<
	ErrorShape = any,
	Value = undefined,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	> = {},
>(
	resolve: ReturnType<typeof createOptionsResolver>,
	formElement: HTMLFormElement | string | (() => HTMLFormElement | null),
	formOptions:
		| CreateFormOptions<ErrorShape, Value, CustomStateHandlers>
		| (() => CreateFormOptions<ErrorShape, Value, CustomStateHandlers>),
): FormInstance<ErrorShape, Value, CustomStateHandlers> {
	type Action = CoreFormAction<ErrorShape>;
	type Options = ReturnType<
		typeof resolve<CreateFormOptions<ErrorShape, Value, CustomStateHandlers>>
	>;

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
	const getOptions = (): Options =>
		resolve(typeof formOptions === 'function' ? formOptions() : formOptions);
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

	function createAction(
		type: 'client' | 'client:async' | 'server',
		result: SubmissionResult<ErrorShape>,
		options: Options,
		extra?: Pick<ActionContext, 'submittedResetKey'>,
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

		return {
			type,
			intent,
			result: finalResult,
			ctx: {
				intentHandlers: options.intentHandlers,
				customStateHandlers: options.customStateHandlers,
				status: getApplyStatus(
					normalizedResult.targetValue,
					finalResult.targetValue,
				),
				getResetValue: () =>
					resolveDefaultValue(
						finalResult.targetValue ?? options.defaultValue,
						options.intentName,
						options.allowMissingItems,
					),
				...extra,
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
		state: FormState<ErrorShape, any>,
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
		state: FormState<ErrorShape, any>,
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
		} satisfies FormContext<ErrorShape, any>;
	}

	return {
		initializeState({ lastState, formOptions } = {}) {
			const options = formOptions ? resolve(formOptions) : getOptions();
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
					lastCustomState: lastState.customState as any,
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

					state = updateFormState(state, {
						type: 'initialize',
						intent,
						result,
						ctx: {
							intentHandlers: options.intentHandlers,
							customStateHandlers: options.customStateHandlers,
							status: getApplyStatus(
								lastResult.targetValue,
								result.targetValue,
							),
							reset() {
								return initializeFormState<ErrorShape, CustomStateHandlers>({
									defaultValue: resolveDefaultValue(
										result.targetValue ?? options.defaultValue,
										options.intentName,
										options.allowMissingItems,
									),
									resetKey: INITIAL_KEY,
									customStateHandlers: options.customStateHandlers,
									lastCustomState: state.customState,
									result,
								});
							},
						},
					});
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

			return updateFormState<ErrorShape, CustomStateHandlers>(state, {
				...action,
				ctx: {
					intentHandlers: action.ctx.intentHandlers,
					customStateHandlers: action.ctx
						.customStateHandlers as CustomStateHandlers,
					status: action.ctx.status,
					reset() {
						return initializeFormState<ErrorShape, CustomStateHandlers>({
							defaultValue: action.ctx.getResetValue(),
							resetKey: action.ctx.resetKey,
							customStateHandlers: action.ctx
								.customStateHandlers as CustomStateHandlers,
							lastCustomState: state.customState,
							result: action.result,
						});
					},
				},
			});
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
							? options.onValidate?.({
									payload: value,
									error: {
										formErrors: null,
										fieldErrors: {},
									},
									intent,
									formElement,
									submitter: event.submitter,
									formData,
									schemaValue: undefined,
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
							formOptions ? resolve(formOptions) : getOptions(),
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

		getFormMetadata(
			state,
			{ formOptions, extendFormMetadata, extendFieldMetadata } = {},
		) {
			return getFormMetadata(
				createContext(state, formOptions ? resolve(formOptions) : getOptions()),
				{ extendFormMetadata, extendFieldMetadata },
			);
		},

		intent: createIntentDispatcher(
			getForm,
			() => getOptions().intentName,
		) as IntentDispatcher<Record<string, any>, DefaultIntentHandlers>,
	};
}
