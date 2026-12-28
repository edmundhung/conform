import {
	type ConfiguredFormOptions,
	type FieldName,
	type MetadataExtensions,
	configureForms as configureDomForms,
} from '@conform-to/dom/future';
import {
	useCallback,
	useContext,
	useMemo,
	useId,
	useState,
	createContext,
} from 'react';
import { getFormElement, getSubmitEvent } from './dom';
import { isNamedField, isStandardSchemaV1 } from './util';
import { useLatest, useSafeLayoutEffect } from './hooks';
import { StandardSchemaV1 } from './standard-schema';
import type {
	FormRef,
	FormsConfig,
	FormContext,
	FormMetadata,
	FormOptions,
	FieldMetadata,
	FormHandle,
	FormCustomState,
	InferOutput,
	InferFormShape,
	DefaultIntentHandlers,
	IntentHandler,
	IntentDispatcher,
	RequireKey,
	CustomStateHandler,
	FormInputEvent,
	FormFocusEvent,
} from './types';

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
	config: Partial<
		FormsConfig<
			BaseErrorShape,
			BaseSchema,
			SchemaErrorShape,
			CustomFormMetadata,
			CustomFieldMetadata,
			GlobalIntentHandlers,
			GlobalCustomStateHandlers
		>
	> = {},
) {
	// Everything but the React parts: option defaults, schema validation and constraints.
	// The metadata extensions see React's additions, so they are applied when reading it.
	const domForms = configureDomForms<
		BaseErrorShape,
		BaseSchema,
		SchemaErrorShape,
		{},
		{},
		GlobalIntentHandlers,
		GlobalCustomStateHandlers
	>({
		intentName: config.intentName,
		serialize: config.serialize,
		intents: config.intents,
		customState: config.customState,
		shouldValidate: config.shouldValidate,
		shouldRevalidate: config.shouldRevalidate,
		isSchema: config.isSchema,
		validateSchema: config.validateSchema,
		isError: config.isError,
		getConstraints: config.getConstraints,
	});

	/**
	 * Global configuration with defaults applied
	 */
	const globalConfig: FormsConfig<
		BaseErrorShape,
		BaseSchema,
		SchemaErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		GlobalIntentHandlers,
		GlobalCustomStateHandlers
	> = {
		...config,
		intents: config.intents,
		customState: config.customState,
		intentName: domForms.intentName,
		shouldValidate: config.shouldValidate ?? 'onSubmit',
		shouldRevalidate:
			config.shouldRevalidate ?? config.shouldValidate ?? 'onSubmit',
		isSchema: (config.isSchema ?? isStandardSchemaV1) as (
			schema: unknown,
		) => schema is BaseSchema,
		validateSchema: config.validateSchema as FormsConfig<
			BaseErrorShape,
			BaseSchema,
			SchemaErrorShape,
			CustomFormMetadata,
			CustomFieldMetadata,
			GlobalIntentHandlers,
			GlobalCustomStateHandlers
		>['validateSchema'],
	};

	/**
	 * Reads form metadata, adding the React parts (`props` and `context`)
	 * before custom extensions see it.
	 */
	function readFormMetadata<ErrorShape extends BaseErrorShape>(
		context: FormContext<
			ErrorShape,
			FormCustomState<GlobalCustomStateHandlers>
		>,
	): FormMetadata<
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		FormCustomState<GlobalCustomStateHandlers>
	> {
		return context.getFormMetadata({
			extraMetadata: {
				props: {
					id: context.formId,
					onSubmit: context.handleSubmit,
					onInput: context.handleInput,
					onBlur: context.handleBlur,
					noValidate: true,
				},
				context,
			},
			extendFormMetadata: globalConfig.extendFormMetadata,
			extendFieldMetadata: globalConfig.extendFieldMetadata,
		});
	}

	/**
	 * React context
	 */
	const ReactFormContext = createContext<
		FormContext<BaseErrorShape, FormCustomState<GlobalCustomStateHandlers>>[]
	>([]);

	/**
	 * Provides form context to child components.
	 * Stacks contexts to support nested forms, with latest context taking priority.
	 */
	function FormProvider(props: {
		context: FormContext<
			BaseErrorShape,
			FormCustomState<GlobalCustomStateHandlers>
		>;
		children: React.ReactNode;
	}): React.ReactElement {
		const stack = useContext(ReactFormContext);
		const value = useMemo(
			// Put the latest form context first to ensure that to be the first one found
			() => [props.context].concat(stack),
			[stack, props.context],
		);

		return (
			<ReactFormContext.Provider value={value}>
				{props.children}
			</ReactFormContext.Provider>
		);
	}

	function useFormContext(
		formId?: string,
	): FormContext<BaseErrorShape, FormCustomState<GlobalCustomStateHandlers>> {
		const contexts = useContext(ReactFormContext);
		const context = formId
			? contexts.find((context) => formId === context.formId)
			: contexts[0];

		if (!context) {
			throw new Error(
				'No form context found. ' +
					'Wrap your component with <FormProvider context={form.context}> ' +
					'where `form` is returned from useForm().',
			);
		}

		return context;
	}

	/**
	 * The main React hook for form management. Handles form state, validation, and submission
	 * while providing access to form metadata, field objects, and form actions.
	 *
	 * It can be called in two ways:
	 * - **Schema first**: Pass a schema as the first argument for automatic validation with type inference
	 * - **Manual configuration**: Pass options with custom `onValidate` handler for manual validation
	 *
	 * See https://conform.guide/api/react/future/useForm
	 *
	 * **Schema first setup with zod:**
	 *
	 * ```tsx
	 * const { form, fields } = useForm(zodSchema, {
	 *   lastResult,
	 *   shouldValidate: 'onBlur',
	 * });
	 *
	 * return (
	 *   <form {...form.props}>
	 *     <input name={fields.email.name} defaultValue={fields.email.defaultValue} />
	 *     <div>{fields.email.errors}</div>
	 *   </form>
	 * );
	 * ```
	 *
	 * **Manual configuration setup with custom validation:**
	 *
	 * ```tsx
	 * const { form, fields } = useForm({
	 *   onValidate({ payload, error }) {
	 *     if (!payload.email) {
	 *       error.fieldErrors.email = ['Required'];
	 *     }
	 *     return error;
	 *   }
	 * });
	 *
	 * return (
	 *   <form {...form.props}>
	 *     <input name={fields.email.name} defaultValue={fields.email.defaultValue} />
	 *     <div>{fields.email.errors}</div>
	 *   </form>
	 * );
	 * ```
	 */
	function useForm<
		Schema extends BaseSchema,
		ErrorShape extends BaseErrorShape,
		Value = InferOutput<Schema>,
		CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
		CustomStateHandlers extends Record<
			string,
			CustomStateHandler<any, any, ErrorShape>
		> = {},
	>(
		schema: Schema,
		options: RequireKey<
			FormOptions<
				InferFormShape<Schema>,
				ErrorShape,
				Value,
				Schema,
				SchemaErrorShape,
				CustomIntentHandlers,
				GlobalIntentHandlers,
				CustomStateHandlers
			>,
			'onValidate'
		>,
	): FormHandle<
		InferFormShape<Schema>,
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		GlobalIntentHandlers & CustomIntentHandlers,
		FormCustomState<GlobalCustomStateHandlers & CustomStateHandlers>
	>;
	function useForm<
		Schema extends BaseSchema,
		ErrorShape extends BaseErrorShape = SchemaErrorShape extends BaseErrorShape
			? SchemaErrorShape
			: BaseErrorShape,
		Value = InferOutput<Schema>,
		CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
		CustomStateHandlers extends Record<
			string,
			CustomStateHandler<any, any, ErrorShape>
		> = {},
	>(
		schema: Schema,
		options: RequireKey<
			FormOptions<
				InferFormShape<Schema>,
				ErrorShape,
				Value,
				Schema,
				SchemaErrorShape,
				CustomIntentHandlers,
				GlobalIntentHandlers,
				CustomStateHandlers
			>,
			SchemaErrorShape extends BaseErrorShape ? never : 'onValidate'
		>,
	): FormHandle<
		InferFormShape<Schema>,
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		GlobalIntentHandlers & CustomIntentHandlers,
		FormCustomState<GlobalCustomStateHandlers & CustomStateHandlers>
	>;
	function useForm<
		FormShape extends Record<string, any> = Record<string, any>,
		ErrorShape extends BaseErrorShape = BaseErrorShape,
		Value = undefined,
		CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
		CustomStateHandlers extends Record<
			string,
			CustomStateHandler<any, any, ErrorShape>
		> = {},
	>(
		options: RequireKey<
			FormOptions<
				FormShape,
				ErrorShape,
				Value,
				undefined,
				SchemaErrorShape,
				CustomIntentHandlers,
				GlobalIntentHandlers,
				CustomStateHandlers
			>,
			'onValidate'
		>,
	): FormHandle<
		FormShape,
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		GlobalIntentHandlers & CustomIntentHandlers,
		FormCustomState<GlobalCustomStateHandlers & CustomStateHandlers>
	>;
	function useForm<
		FormShape extends Record<string, any> = Record<string, any>,
		ErrorShape extends BaseErrorShape = BaseErrorShape,
		Value = undefined,
	>(
		schemaOrOptions:
			| BaseSchema
			| FormOptions<
					FormShape,
					ErrorShape,
					Value,
					undefined,
					any,
					any,
					any,
					any
			  >,
		maybeOptions?: FormOptions<
			any,
			ErrorShape,
			Value,
			undefined,
			any,
			any,
			any,
			any
		>,
	): FormHandle<
		Record<string, any>,
		ErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		Record<string, IntentHandler>,
		Record<string, unknown>
	> {
		// implementation signature is broader than the public overloads above
		let schema: BaseSchema | undefined;
		let options: FormOptions<
			any,
			ErrorShape,
			Value,
			undefined,
			any,
			any,
			any,
			any
		>;

		if (globalConfig.isSchema(schemaOrOptions)) {
			schema = schemaOrOptions;
			options = maybeOptions ?? {};
		} else {
			options = schemaOrOptions;
		}

		const fallbackId = useId();
		const formId = options.id ?? `form-${fallbackId}`;
		// Resolved every render, as main did when calling useConform. The overloads
		// above require `onValidate` when the schema's errors don't match the
		// configured error shape, which `createForm` can't check from here.
		const formOptions = {
			...options,
			id: formId,
			schema,
			onValidate:
				schema || options.onValidate
					? options.onValidate
					: // To avoid conform falling back to server validation,
						// if neither schema nor validation handler is provided,
						// we just treat it as a valid client submission
						() => ({ error: null }),
		} as ConfiguredFormOptions<
			BaseSchema,
			ErrorShape,
			Value,
			BaseErrorShape,
			SchemaErrorShape,
			{},
			GlobalIntentHandlers,
			{}
		> &
			Pick<typeof options, 'key' | 'onSubmit' | 'onInput' | 'onBlur'>;
		// Both refs hold the committed values. They must be declared before the
		// effects below, which read them through the form instance's getters.
		const optionsRef = useLatest(formOptions);
		const formIdRef = useLatest(formId);
		const [formInstance] = useState(() =>
			domForms.createForm<BaseSchema, ErrorShape, Value>(
				() => getFormElement(formIdRef.current),
				() => optionsRef.current,
			),
		);
		const [state, setState] = useState(() => formInstance.initializeState());
		// The props this hook has handled, as React state so a render React
		// throws away leaves no trace ("Storing information from previous renders")
		const [handled, setHandled] = useState({
			key: options.key,
			result: options.lastResult,
		});

		if (options.key !== handled.key) {
			setHandled({ ...handled, key: options.key });
			setState((current) =>
				formInstance.initializeState({ lastState: current, formOptions }),
			);
		} else if (options.lastResult && options.lastResult !== handled.result) {
			setHandled({ ...handled, result: options.lastResult });

			const action = formInstance.handleResult(options.lastResult, {
				formOptions,
			});

			if (action) {
				setState((current) => formInstance.updateState(current, action));
			}
		}

		// The cleanup cancels pending async validation on unmount.
		// StrictMode's extra run just subscribes again.
		useSafeLayoutEffect(
			() =>
				formInstance.subscribe((action) =>
					setState((current) => formInstance.updateState(current, action)),
				),
			[formInstance],
		);

		// After React has updated the page: input values, resets, onError and fieldset notices
		useSafeLayoutEffect(() => {
			formInstance.updateInputs(state);
		}, [formInstance, state]);

		const handleSubmit = useCallback(
			(event: React.FormEvent<HTMLFormElement>) => {
				// Submit events from a form rendered in a portal bubble through the
				// React tree. Ignore them unless they originated from this form.
				if (event.target !== event.currentTarget) {
					return;
				}

				const nativeEvent = getSubmitEvent(event);
				let submit: ReturnType<typeof formInstance.handleSubmit>;

				try {
					submit = formInstance.handleSubmit(nativeEvent);
				} finally {
					// React tracks `preventDefault()` on its own event object, and code
					// after this handler (e.g. React Router's <Form>) checks it there
					if (nativeEvent.defaultPrevented && !event.isDefaultPrevented()) {
						event.preventDefault();
					}
				}

				if (submit) {
					optionsRef.current.onSubmit?.(event, submit);
				}
			},
			[formInstance, optionsRef],
		);
		const intent = useIntent<FormShape, GlobalIntentHandlers>(formId);
		const context = useMemo<
			FormContext<ErrorShape, FormCustomState<GlobalCustomStateHandlers>>
		>(
			() => ({
				formId,
				intentName: globalConfig.intentName,
				state,
				getFormMetadata<
					ExtraMetadata extends Record<string, unknown>,
					ExtendedFormMetadata extends Record<string, unknown>,
					ExtendedFieldMetadata extends Record<string, unknown>,
				>(
					metadataOptions: MetadataExtensions<
						ErrorShape,
						FormCustomState<GlobalCustomStateHandlers>,
						ExtraMetadata,
						ExtendedFormMetadata,
						ExtendedFieldMetadata
					>,
				) {
					return formInstance.getFormMetadata<
						ExtraMetadata,
						ExtendedFormMetadata,
						ExtendedFieldMetadata
					>(state, { ...metadataOptions, formOptions });
				},
				handleSubmit,
				handleInput(event) {
					if (
						!isNamedField(event.target) ||
						event.target.form === null ||
						event.target.form !== getFormElement(formId)
					) {
						return;
					}

					// Inherit from the React event and forward the control methods to it,
					// so React and ancestor handlers see `preventDefault()` and `stopPropagation()`
					const inputEvent: FormInputEvent = Object.assign(
						Object.create(event),
						{
							target: event.target,
							currentTarget: event.target.form,
							preventDefault: () => event.preventDefault(),
							stopPropagation: () => event.stopPropagation(),
						},
					);

					optionsRef.current.onInput?.(inputEvent);

					if (event.defaultPrevented) {
						return;
					}

					formInstance.handleInput(event.nativeEvent, state);
				},
				handleBlur(event) {
					if (
						!isNamedField(event.target) ||
						event.target.form === null ||
						event.target.form !== getFormElement(formId)
					) {
						return;
					}

					// Inherit from the React event and forward the control methods to it,
					// so React and ancestor handlers see `preventDefault()` and `stopPropagation()`
					const blurEvent: FormFocusEvent = Object.assign(
						Object.create(event),
						{
							target: event.target,
							currentTarget: event.target.form,
							preventDefault: () => event.preventDefault(),
							stopPropagation: () => event.stopPropagation(),
						},
					);

					optionsRef.current.onBlur?.(blurEvent);

					if (event.defaultPrevented) {
						return;
					}

					formInstance.handleBlur(event.nativeEvent, state);
				},
			}),
			// formOptions is new every render. List the options that metadata reads
			// instead, so the context only changes when what children see changes.
			// eslint-disable-next-line react-hooks/exhaustive-deps
			[
				formId,
				state,
				handleSubmit,
				formInstance,
				optionsRef,
				schema,
				options.constraint,
				options.serialize,
			],
		);
		const form = useMemo(() => readFormMetadata(context), [context]);
		const fields = useMemo(() => form.getFieldset(), [form]);

		return {
			form,
			fields,
			intent,
		};
	}

	/**
	 * A React hook that provides access to form-level metadata and state.
	 * Requires `FormProvider` context when used in child components.
	 *
	 * See https://conform.guide/api/react/future/useFormMetadata
	 *
	 * **Example:**
	 * ```tsx
	 * function ErrorSummary() {
	 *   const form = useFormMetadata();
	 *
	 *   if (form.valid) return null;
	 *
	 *   return (
	 *     <div>Please fix {Object.keys(form.fieldErrors).length} errors</div>
	 *   );
	 * }
	 * ```
	 */
	function useFormMetadata(
		options: {
			formId?: string;
		} = {},
	): FormMetadata<
		BaseErrorShape,
		CustomFormMetadata,
		CustomFieldMetadata,
		FormCustomState<GlobalCustomStateHandlers>
	> {
		const context = useFormContext(options.formId);

		return useMemo(() => readFormMetadata(context), [context]);
	}

	/**
	 * A React hook that provides access to a specific field's metadata and state.
	 * Requires `FormProvider` context when used in child components.
	 *
	 * See https://conform.guide/api/react/future/useField
	 *
	 * **Example:**
	 * ```tsx
	 * function FormField({ name, label }) {
	 *   const field = useField(name);
	 *
	 *   return (
	 *     <div>
	 *       <label htmlFor={field.id}>{label}</label>
	 *       <input id={field.id} name={field.name} defaultValue={field.defaultValue} />
	 *       {field.errors && <div>{field.errors.join(', ')}</div>}
	 *     </div>
	 *   );
	 * }
	 * ```
	 */
	function useField<FieldShape = any>(
		name: FieldName<FieldShape>,
		options: {
			formId?: string;
		} = {},
	): FieldMetadata<FieldShape, BaseErrorShape, CustomFieldMetadata> {
		const context = useFormContext(options.formId);
		return useMemo(
			() => readFormMetadata(context).getField(name),
			[context, name],
		);
	}

	/**
	 * A React hook that provides an intent dispatcher for programmatic form actions.
	 * Intent dispatchers allow you to trigger form operations like validation, field updates,
	 * and array manipulations without manual form submission.
	 *
	 * See https://conform.guide/api/react/future/useIntent
	 *
	 * **Example:**
	 * ```tsx
	 * function ResetButton() {
	 *   const buttonRef = useRef<HTMLButtonElement>(null);
	 *   const intent = useIntent(buttonRef);
	 *
	 *   return (
	 *     <button type="button" ref={buttonRef} onClick={() => intent.reset()}>
	 *       Reset Form
	 *     </button>
	 *   );
	 * }
	 * ```
	 */
	function useIntent(
		formRef: FormRef,
	): IntentDispatcher<
		Record<string, any>,
		DefaultIntentHandlers & GlobalIntentHandlers
	>;
	function useIntent<
		IntentHandlers extends Record<string, IntentHandler<any, any>>,
	>(
		formRef: FormRef,
	): IntentDispatcher<
		Record<string, any>,
		DefaultIntentHandlers & GlobalIntentHandlers & IntentHandlers
	>;
	function useIntent<FormShape extends Record<string, any>>(
		formRef: FormRef,
	): IntentDispatcher<FormShape, DefaultIntentHandlers & GlobalIntentHandlers>;
	function useIntent<
		FormShape extends Record<string, any>,
		IntentHandlers extends Record<string, IntentHandler<any, any>>,
	>(
		formRef: FormRef,
	): IntentDispatcher<
		FormShape,
		DefaultIntentHandlers & GlobalIntentHandlers & IntentHandlers
	>;
	function useIntent(formRef: FormRef) {
		return useMemo(
			() => domForms.createIntentDispatcher(() => getFormElement(formRef)),
			[formRef],
		);
	}

	return {
		FormProvider,
		useForm,
		useFormMetadata,
		useField,
		useIntent,
		config: globalConfig,
	};
}

const defaultForms = configureForms();

/**
 * Provides form context to child components.
 * Stacks contexts to support nested forms, with latest context taking priority.
 */
export const FormProvider = defaultForms.FormProvider;

/**
 * The main React hook for form management. Handles form state, validation, and submission
 * while providing access to form metadata, field objects, and form actions.
 *
 * It can be called in two ways:
 * - **Schema first**: Pass a schema as the first argument for automatic validation with type inference
 * - **Manual configuration**: Pass options with custom `onValidate` handler for manual validation
 *
 * See https://conform.guide/api/react/future/useForm
 *
 * **Schema first setup with zod:**
 *
 * ```tsx
 * const { form, fields } = useForm(zodSchema, {
 *   lastResult,
 *   shouldValidate: 'onBlur',
 * });
 *
 * return (
 *   <form {...form.props}>
 *     <input name={fields.email.name} defaultValue={fields.email.defaultValue} />
 *     <div>{fields.email.errors}</div>
 *   </form>
 * );
 * ```
 *
 * **Manual configuration setup with custom validation:**
 *
 * ```tsx
 * const { form, fields } = useForm({
 *   onValidate({ payload, error }) {
 *     if (!payload.email) {
 *       error.fieldErrors.email = ['Required'];
 *     }
 *     return error;
 *   }
 * });
 *
 * return (
 *   <form {...form.props}>
 *     <input name={fields.email.name} defaultValue={fields.email.defaultValue} />
 *     <div>{fields.email.errors}</div>
 *   </form>
 * );
 * ```
 */
export const useForm = defaultForms.useForm;

/**
 * A React hook that provides access to form-level metadata and state.
 * Requires `FormProvider` context when used in child components.
 *
 * See https://conform.guide/api/react/future/useFormMetadata
 *
 * **Example:**
 * ```tsx
 * function ErrorSummary() {
 *   const form = useFormMetadata();
 *
 *   if (form.valid) return null;
 *
 *   return (
 *     <div>Please fix {Object.keys(form.fieldErrors).length} errors</div>
 *   );
 * }
 * ```
 */
export const useFormMetadata = defaultForms.useFormMetadata;

/**
 * A React hook that provides access to a specific field's metadata and state.
 * Requires `FormProvider` context when used in child components.
 *
 * See https://conform.guide/api/react/future/useField
 *
 * **Example:**
 * ```tsx
 * function FormField({ name, label }) {
 *   const field = useField(name);
 *
 *   return (
 *     <div>
 *       <label htmlFor={field.id}>{label}</label>
 *       <input id={field.id} name={field.name} defaultValue={field.defaultValue} />
 *       {field.errors && <div>{field.errors.join(', ')}</div>}
 *     </div>
 *   );
 * }
 * ```
 */
export const useField = defaultForms.useField;

/**
 * A React hook that provides an intent dispatcher for programmatic form actions.
 * Intent dispatchers allow you to trigger form operations like validation, field updates,
 * and array manipulations without manual form submission.
 *
 * See https://conform.guide/api/react/future/useIntent
 *
 * **Example:**
 * ```tsx
 * function ResetButton() {
 *   const buttonRef = useRef<HTMLButtonElement>(null);
 *   const intent = useIntent(buttonRef);
 *
 *   return (
 *     <button type="button" ref={buttonRef} onClick={() => intent.reset()}>
 *       Reset Form
 *     </button>
 *   );
 * }
 * ```
 */
export const useIntent = defaultForms.useIntent;
