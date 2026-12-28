import {
	type FormValue,
	type ParseSubmissionOptions,
	type Serialize,
	type SubmissionResult,
	deepEqual,
	change,
	focus,
	blur,
	createGlobalFormsObserver,
	getFormData,
	isFieldElement,
	parseSubmission,
	requestSubmit,
	report,
	normalizeFormError,
	defaultSerialize,
	isPlainObject,
	isGlobalInstance,
	dispatchInternalUpdateEvent,
} from '@conform-to/dom/future';
import {
	useEffect,
	useRef,
	useSyncExternalStore,
	useCallback,
	useMemo,
	useState,
	useLayoutEffect,
	forwardRef,
} from 'react';
import { resolveDefaultValue, resolveValidateResult } from './util';
import { getApplyStatus, initializeState, updateState } from './state';
import type {
	Control,
	Selector,
	UseFormDataOptions,
	ValidateHandler,
	ErrorHandler,
	SubmitHandler,
	FormState,
	FormRef,
	BaseControlProps,
	StandardControlOptions,
	DefaultControlValue,
	CheckedControlOptions,
	CustomControlOptions,
	ControlOptions,
	IntentHandler,
	FormCustomState,
	CustomStateHandler,
} from './types';
import { parseIntent, resolveIntent, applyIntent } from './intent';
import {
	deriveDefaultPayload,
	getFormElement,
	resolveControlPayload,
	getSubmitEvent,
	initializeField,
	updateFormValue,
	resetFormValue,
	cleanupPreservedInputs,
	preserveInputs,
} from './dom';
import { flushSync } from 'react-dom';

// Static reset key for consistent hydration during Next.js prerendering
// See: https://nextjs.org/docs/messages/next-prerender-current-time-client
export const INITIAL_KEY = 'INITIAL_KEY';

const observer = createGlobalFormsObserver({
	// Render every control reset by the same native reset in one go, before
	// form data subscribers read the form
	batchResetUpdates: flushSync,
});

/**
 * Preserves form field values when its contents are unmounted.
 * Useful for multi-step forms and virtualized lists.
 *
 * See https://conform.guide/api/react/future/PreserveBoundary
 */
export function PreserveBoundary(props: {
	/**
	 * A unique name for the boundary within the form. Used to ensure proper
	 * unmount/remount behavior and to isolate preserved inputs between boundaries.
	 */
	name: string;
	/**
	 * The id of the form to associate with. Only needed when the boundary
	 * is rendered outside the form element.
	 */
	form?: string;
	children: React.ReactNode;
}): React.ReactElement {
	// name is used as key so React properly unmounts/remounts when switching
	// between boundaries. Without it, both sides of a ternary share
	// key={undefined} and React reuses the instance (useId and key prop
	// can't help here). This is why name is required.
	return <PreserveBoundaryImpl key={props.name} {...props} />;
}

function PreserveBoundaryImpl(props: {
	name: string;
	form?: string;
	children: React.ReactNode;
}): React.ReactElement {
	const fieldsetRef = useRef<HTMLFieldSetElement>(null);

	// useLayoutEffect to restore values before paint, avoiding flash of default values
	useSafeLayoutEffect(() => {
		const fieldset = fieldsetRef.current;

		if (!fieldset || !fieldset.form) {
			return;
		}

		const form = fieldset.form;

		// On mount: restore values from preserved inputs
		cleanupPreservedInputs(fieldset, form, props.name);

		return () => {
			// On unmount: preserve input values
			preserveInputs(
				fieldset.querySelectorAll<
					HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
				>('input,select,textarea'),
				form,
				props.name,
			);
		};
	}, [props.name]);

	return (
		<fieldset
			ref={fieldsetRef}
			form={props.form}
			style={{ display: 'contents' }}
		>
			{props.children}
		</fieldset>
	);
}

/**
 * Core form hook that manages form state, validation, and submission.
 * Handles both sync and async validation, intent dispatching, and DOM updates.
 */
export function useConform<
	FormShape extends Record<string, any>,
	ErrorShape,
	Value = undefined,
	SchemaValue = undefined,
	SchemaErrorShape = unknown,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	> = {},
>(
	formRef: FormRef,
	options: {
		key?: string | undefined;
		defaultValue?:
			| Record<string, FormValue>
			| URLSearchParams
			| null
			| undefined;
		serialize: Serialize;
		intentName: string;
		allowMissingItems?: ParseSubmissionOptions['allowMissingItems'];
		intentHandlers: Record<string, IntentHandler<any, any>>;
		customStateHandlers?: CustomStateHandlers | undefined;
		lastResult?: SubmissionResult<NoInfer<ErrorShape>> | null | undefined;
		onValidate?:
			| ValidateHandler<ErrorShape, Value, SchemaValue, SchemaErrorShape>
			| undefined;
		onError?: ErrorHandler<ErrorShape> | undefined;
		onSubmit?:
			| SubmitHandler<FormShape, NoInfer<ErrorShape>, NoInfer<Value>>
			| undefined;
	},
): [
	FormState<ErrorShape, FormCustomState<CustomStateHandlers>>,
	(event: React.FormEvent<HTMLFormElement>) => void,
] {
	const { lastResult } = options;
	const [state, setState] = useState<
		FormState<ErrorShape, FormCustomState<CustomStateHandlers>>
	>(() => {
		let state = initializeState<ErrorShape, CustomStateHandlers>({
			defaultValue: resolveDefaultValue(
				options.defaultValue,
				options.intentName,
				options.allowMissingItems,
			),
			customStateHandlers: options.customStateHandlers,
			resetKey: INITIAL_KEY,
		});

		if (lastResult) {
			const intent = parseIntent(lastResult.submission.intent, {
				handlers: options.intentHandlers,
			});

			if (intent) {
				const result = applyIntent(lastResult, intent, {
					handlers: options.intentHandlers,
				});

				state = updateState(state, {
					type: 'initialize',
					intent,
					result,
					ctx: {
						intentHandlers: options.intentHandlers,
						customStateHandlers: options.customStateHandlers,
						status: getApplyStatus(lastResult.targetValue, result.targetValue),
						reset() {
							return initializeState<ErrorShape, CustomStateHandlers>({
								defaultValue: resolveDefaultValue(
									result.targetValue ?? options.defaultValue,
									options.intentName,
									options.allowMissingItems,
								),
								resetKey: INITIAL_KEY,
								customStateHandlers: options.customStateHandlers,
								lastCustomState: state.customState,
								result: result,
							});
						},
					},
				});
			}
		}

		return state;
	});
	// The `key` and `lastResult` this form has handled. In React state rather
	// than refs, so a render React throws away (e.g. a transition interrupted by
	// an urgent update) takes them with it, and the next render handles them again.
	const [handled, setHandled] = useState({
		key: options.key,
		result: lastResult,
	});
	const resetKeyRef = useRef(state.resetKey);
	const optionsRef = useLatest(options);
	// The form version when the request each `lastResult` answers was sent
	// (`null` if none). Reading it clears the pending request, so a render React
	// redoes reuses the first reading and still checks it against the current form.
	const resultVersionsRef = useRef(
		new WeakMap<SubmissionResult<ErrorShape>, number | null>(),
	);
	// Bumped whenever the form values change (user input, intents and key
	// changes), so a result for an earlier submission can be recognized as stale.
	const valueVersionRef = useRef(0);
	// The form version when the latest request was sent to the server
	const pendingVersionRef = useRef<number | null>(null);
	const pendingValueRef = useRef<Record<string, FormValue> | undefined>(
		undefined,
	);
	const lastAsyncResultRef = useRef<{
		result: SubmissionResult<ErrorShape>;
		resolvedValue: Value | undefined;
	} | null>(null);
	const abortControllerRef = useRef<AbortController | null>(null);
	const handleSubmission = useCallback(
		(
			type: 'server' | 'client' | 'client:async',
			result: SubmissionResult<ErrorShape>,
			options = optionsRef.current,
		) => {
			const normalizedResult = !result.error
				? result
				: {
						...result,
						error: normalizeFormError(result.error),
					};
			const intent = parseIntent(result.submission.intent, {
				handlers: options.intentHandlers,
			});

			if (!intent) {
				throw new Error(
					`Invalid form intent found in the submission result; Received intent: ${result.submission.intent}`,
				);
			}

			const formElement = getFormElement(formRef);
			const finalResult =
				type === 'client'
					? applyIntent(normalizedResult, intent, {
							handlers: options.intentHandlers,
						})
					: normalizedResult;
			const shouldNotifyFormUpdate =
				// Server results can replace values too. The async client phase only
				// resolves validation for the target applied by the initial client phase.
				type !== 'client:async' &&
				(finalResult.reset || typeof finalResult.targetValue !== 'undefined');

			if (type === 'client' && shouldNotifyFormUpdate) {
				valueVersionRef.current++;
			}

			if (formElement && shouldNotifyFormUpdate) {
				dispatchInternalUpdateEvent(formElement);
			}

			setState((current) =>
				updateState(current, {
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
						reset() {
							return initializeState<ErrorShape, CustomStateHandlers>({
								defaultValue: resolveDefaultValue(
									finalResult.targetValue ?? options.defaultValue,
									options.intentName,
									options.allowMissingItems,
								),
								customStateHandlers: options.customStateHandlers,
								lastCustomState: current.customState,
								result: finalResult,
							});
						},
					},
				}),
			);

			// TODO: move on error handler to a new effect
			if (formElement && finalResult.error) {
				optionsRef.current.onError?.({
					formElement,
					error: finalResult.error,
					intent: intent,
				});
			}

			return finalResult;
		},
		[formRef, optionsRef],
	);

	if (options.key !== handled.key) {
		setHandled({ key: options.key, result: handled.result });
		valueVersionRef.current++;
		const formElement = getFormElement(formRef);

		if (formElement) {
			dispatchInternalUpdateEvent(formElement);
		}

		setState((current) =>
			initializeState<ErrorShape, CustomStateHandlers>({
				defaultValue: resolveDefaultValue(
					options.defaultValue,
					options.intentName,
					options.allowMissingItems,
				),
				customStateHandlers: options.customStateHandlers,
				lastCustomState: current.customState,
			}),
		);
	} else if (lastResult && lastResult !== handled.result) {
		let submittedVersion = resultVersionsRef.current.get(lastResult);

		setHandled({ key: handled.key, result: lastResult });

		if (submittedVersion === undefined) {
			submittedVersion = pendingVersionRef.current;
			// Treat the result as the answer to the latest request, if any
			pendingVersionRef.current = null;
			resultVersionsRef.current.set(lastResult, submittedVersion);
		}

		// Ignore the result if the form changed after the request was sent
		if (
			submittedVersion === null ||
			submittedVersion === valueVersionRef.current
		) {
			handleSubmission('server', lastResult, options);
		}
	}

	useEffect(() => {
		return () => {
			// Cancel pending validation request
			abortControllerRef.current?.abort('The component is unmounted');
		};
	}, []);

	useEffect(() => {
		const handleInput = (event: Event) => {
			const target = event.target;

			if (
				// Listening in the capture phase means no handler has run yet, so a
				// prevented event can only be one Conform dispatched for its own update
				!event.defaultPrevented &&
				(isFieldElement(target) || target instanceof HTMLFieldSetElement) &&
				target.name !== '' &&
				target.form === getFormElement(formRef)
			) {
				valueVersionRef.current++;
			}
		};

		document.addEventListener('input', handleInput, true);

		return () => {
			document.removeEventListener('input', handleInput, true);
		};
	}, [formRef]);

	useSafeLayoutEffect(() => {
		const formElement = getFormElement(formRef);

		// Reset the form values if the reset key changes
		if (formElement && state.resetKey !== resetKeyRef.current) {
			resetKeyRef.current = state.resetKey;
			resetFormValue(
				formElement,
				state.defaultValue,
				optionsRef.current.serialize,
			);
			pendingValueRef.current = undefined;
		}
	}, [formRef, state.resetKey, state.defaultValue, optionsRef]);

	useSafeLayoutEffect(() => {
		if (state.targetValue) {
			const formElement = getFormElement(formRef);

			if (!formElement) {
				// eslint-disable-next-line no-console
				console.error('Failed to update form value; No form element found');
				return;
			}

			updateFormValue(
				formElement,
				state.targetValue,
				optionsRef.current.serialize,
			);
		}

		pendingValueRef.current = undefined;
	}, [formRef, state.targetValue, optionsRef]);

	const handleSubmit = useCallback(
		(event: React.FormEvent<HTMLFormElement>) => {
			// Submit events from a form rendered in a portal bubble through the
			// React tree. Ignore them unless they originated from this form.
			if (event.target !== event.currentTarget) {
				return;
			}

			try {
				const abortController = new AbortController();

				// Keep track of the abort controller so we can cancel the previous request if a new one is made
				abortControllerRef.current?.abort('A new submission is made');
				abortControllerRef.current = abortController;

				let result: SubmissionResult<ErrorShape> | undefined;
				let resolvedValue: Value | undefined;

				const formElement = event.currentTarget;
				const submitEvent = getSubmitEvent(event);
				const formData = getFormData(formElement, submitEvent.submitter);
				const submission = parseSubmission(formData, {
					intentName: optionsRef.current.intentName,
					allowMissingItems: optionsRef.current.allowMissingItems,
				});
				const intent = parseIntent(submission.intent, {
					handlers: optionsRef.current.intentHandlers,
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

				// Override submission value if the pending value is not applied yet (i.e. batch updates)
				if (pendingValueRef.current !== undefined) {
					submission.payload = pendingValueRef.current;
				}

				const lastAsyncResult = lastAsyncResultRef.current;

				// Clear the last async result so it won't affect the next submission
				lastAsyncResultRef.current = null;

				if (
					lastAsyncResult &&
					// Only default submission will be re-submitted after async validation
					intent?.type === 'submit' &&
					// Ensure the submission payload is the same as the one being validated
					deepEqual(
						submission.payload,
						lastAsyncResult.result.submission.payload,
					)
				) {
					result = lastAsyncResult.result;
					resolvedValue = lastAsyncResult.resolvedValue;
				} else {
					const value = resolveIntent(submission, {
						handlers: optionsRef.current.intentHandlers,
						intent,
						allowMissingItems: optionsRef.current.allowMissingItems,
					});
					const submissionResult = report<ErrorShape>(submission, {
						keepFiles: true,
						targetValue: value,
					});

					const validateResult =
						// Skip validation on form reset
						value !== undefined
							? optionsRef.current.onValidate?.({
									payload: value,
									error: {
										formErrors: null,
										fieldErrors: {},
									},
									intent,
									formElement,
									submitter: submitEvent.submitter,
									formData,
									schemaValue: undefined,
								})
							: { error: null };

					const { syncResult, asyncResult } =
						resolveValidateResult(validateResult);

					if (typeof syncResult !== 'undefined') {
						submissionResult.error = syncResult.error;
						resolvedValue = syncResult.value;
					}

					if (typeof asyncResult !== 'undefined') {
						// Update the form when the validation result is resolved
						asyncResult.then(({ error, value }) => {
							// Update the form with the validation result
							// There is no need to flush the update in this case
							if (!abortController.signal.aborted) {
								submissionResult.error = error;

								handleSubmission('client:async', submissionResult);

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
										if (abortController.signal.aborted) {
											return;
										}

										lastAsyncResultRef.current = {
											resolvedValue: value,
											result: submissionResult,
										};
										requestSubmit(formElement, submitEvent.submitter);
									}, 0);
								}
							}
						});
					}

					const clientResult = handleSubmission('client', submissionResult);

					if (clientResult.reset || clientResult.targetValue !== undefined) {
						pendingValueRef.current =
							clientResult.targetValue ??
							resolveDefaultValue(
								optionsRef.current.defaultValue,
								optionsRef.current.intentName,
								optionsRef.current.allowMissingItems,
							);
					}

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

				const submittedVersion = valueVersionRef.current;

				// We might not prevent form submission if server validation is required
				if (!event.isDefaultPrevented()) {
					pendingVersionRef.current = submittedVersion;
				}

				// But the `onSubmit` handler should be triggered only if there is no intent
				if (!event.isDefaultPrevented() && intent?.type === 'submit') {
					optionsRef.current.onSubmit?.(event, {
						formData,
						get value() {
							if (typeof resolvedValue === 'undefined') {
								throw new Error(
									'`value` is not available; Please make sure you have included the value in the `onValidate` result.',
								);
							}

							return resolvedValue;
						},
						update(options) {
							if (
								!abortController.signal.aborted &&
								// Ignore the result if the form changed after the submission
								submittedVersion === valueVersionRef.current
							) {
								const submissionResult = report(result.submission, {
									error: options.error,
									targetValue: options.targetValue,
									reset: options.reset,
									keepFiles: true,
								});
								handleSubmission('server', submissionResult);
							}
						},
					});
				}
			} catch (error) {
				// Don't let the browser fall back to a native submission, which would
				// navigate away and lose what the user entered
				event.preventDefault();
				throw error;
			}
		},
		[handleSubmission, optionsRef],
	);

	return [state, handleSubmit];
}

/**
 * A React hook that lets you sync the state of an input and dispatch native form events from it.
 * This is useful when emulating native input behavior — typically by rendering a hidden base control
 * and syncing it with a custom input.
 *
 * **Example:**
 * ```ts
 * const control = useControl(options);
 * ```
 */
export function useControl<Value, DefaultValue>(
	options: CustomControlOptions<Value, DefaultValue>,
): Control<Value, DefaultValue, Value>;
export function useControl<Value extends DefaultControlValue>(
	options?: StandardControlOptions<Value>,
): Control<Value>;
export function useControl(
	options: CheckedControlOptions,
): Control<boolean, string>;
export function useControl(options: ControlOptions = {}): Control<any> {
	const inputRef = useRef<
		| HTMLInputElement
		| HTMLSelectElement
		| HTMLTextAreaElement
		| HTMLFieldSetElement
		| Array<HTMLInputElement>
		| null
	>(null);
	const formRef = useMemo(
		() => ({
			get current() {
				const input = inputRef.current;
				if (!input) {
					return null;
				}
				return Array.isArray(input) ? (input[0]?.form ?? null) : input.form;
			},
		}),
		[],
	);
	const optionDefaultValue = deriveDefaultPayload(options);
	const [structuralOverride, setStructuralOverride] = useState<{
		value: unknown;
	} | null>(null);
	// Mirrors the override for the reset callback, which runs outside render
	const structuralOverrideRef = useRef(structuralOverride);
	const hasInternalUpdateSinceChangeRef = useRef(false);
	const isStructuralControl = isGlobalInstance(
		inputRef.current,
		'HTMLFieldSetElement',
	);

	/**
	 * A fieldset has no value property. BaseControl represents its payload by
	 * rendering hidden descendants from control.defaultValue, so control.change()
	 * stores an override in React state. Until then, the fieldset follows the
	 * latest option directly, just like a standard control.
	 *
	 * Conform dispatches an internal event before replacing form values through a
	 * reset, target value or new form key. Once that happens, the option becomes
	 * the source of truth until the next control.change(), which replaces the
	 * override and clears the marker. Keeping the inactive override avoids another
	 * render just to clear stale state.
	 *
	 * A native form reset restores each descendant to its own default, which is
	 * the override itself. Once the reset is done and was not canceled, the
	 * override is dropped so the descendants re-render from the latest option,
	 * unless control.change() has replaced it since the reset event.
	 */
	const defaultValue =
		isStructuralControl &&
		structuralOverride !== null &&
		!hasInternalUpdateSinceChangeRef.current
			? structuralOverride.value
			: optionDefaultValue;

	const eventDispatched = useRef<{
		change?: number;
		focus?: number;
		blur?: number;
	}>({});

	const snapshotRef = useRef(defaultValue);
	const optionsRef = useRef(options);

	useEffect(() => {
		optionsRef.current = options;
	});

	useEffect(
		() =>
			observer.onInternalUpdate((event) => {
				const input = inputRef.current;

				if (
					input &&
					input instanceof HTMLFieldSetElement &&
					event.target === input.form
				) {
					hasInternalUpdateSinceChangeRef.current = true;
				}
			}),
		[],
	);

	useEffect(
		() =>
			observer.onFormReset((event) => {
				const input = inputRef.current;
				const override = structuralOverrideRef.current;
				const form = event.target;

				if (
					override === null ||
					!(input instanceof HTMLFieldSetElement) ||
					form !== input.form
				) {
					return;
				}

				// The observer runs this once the reset is done and was not canceled.
				// Skip it if control.change() replaced the override, or the fieldset
				// was replaced or moved to another form in the meantime.
				return () => {
					if (
						structuralOverrideRef.current === override &&
						inputRef.current === input &&
						input.form === form
					) {
						structuralOverrideRef.current = null;
						setStructuralOverride(null);
					}
				};
			}),
		[],
	);

	const payloadSnapshot = useSyncExternalStore(
		useCallback(
			(callback) =>
				observer.onFieldUpdate((event) => {
					const input = event.target;

					if (
						Array.isArray(inputRef.current)
							? inputRef.current.some((item) => item === input)
							: inputRef.current?.contains(input)
					) {
						callback();
					}
				}),
			[],
		),
		() => {
			const input = inputRef.current;
			const prev = snapshotRef.current;
			const next = input ? resolveControlPayload(input) : defaultValue;

			if (deepEqual(prev, next)) {
				return prev;
			}

			snapshotRef.current = next;
			return next;
		},
		() => snapshotRef.current,
	);

	useEffect(() => {
		const createEventListener = (
			listener: 'change' | 'focus' | 'blur',
			event: Event,
		) => {
			if (
				Array.isArray(inputRef.current)
					? inputRef.current.some((item) => item === event.target)
					: event.target instanceof Node &&
						inputRef.current?.contains(event.target)
			) {
				const timer = eventDispatched.current[listener];

				if (timer) {
					clearTimeout(timer);
				}

				eventDispatched.current[listener] = window.setTimeout(() => {
					eventDispatched.current[listener] = undefined;
				});

				if (listener === 'focus') {
					optionsRef.current?.onFocus?.();
				}
			}
		};
		const inputHandler = createEventListener.bind(null, 'change');
		const focusHandler = createEventListener.bind(null, 'focus');
		const blurHandler = createEventListener.bind(null, 'blur');

		document.addEventListener('input', inputHandler, true);
		document.addEventListener('focusin', focusHandler, true);
		document.addEventListener('focusout', blurHandler, true);

		return () => {
			document.removeEventListener('input', inputHandler, true);
			document.removeEventListener('focusin', focusHandler, true);
			document.removeEventListener('focusout', blurHandler, true);
		};
	}, []);

	return {
		defaultValue,
		get payload() {
			if (payloadSnapshot != null && 'parse' in options) {
				try {
					return options.parse(payloadSnapshot);
				} catch (error) {
					let payloadText = '';

					try {
						payloadText = JSON.stringify(payloadSnapshot, null, 2);
					} catch {
						payloadText = '<unserializable payload>';
					}

					throw new Error(
						`Failed to parse the payload. Received ${payloadText}.`,
						{ cause: error },
					);
				}
			}

			return payloadSnapshot;
		},
		get value() {
			if (payloadSnapshot === null) {
				return '';
			}

			if (typeof payloadSnapshot === 'string') {
				return payloadSnapshot;
			}

			return undefined;
		},
		get checked() {
			if (payloadSnapshot === null) {
				return false;
			}

			const value = 'value' in options && options.value ? options.value : 'on';

			if (payloadSnapshot === value) {
				return true;
			}

			return undefined;
		},
		get options() {
			if (payloadSnapshot === null) {
				return [];
			}

			if (
				Array.isArray(payloadSnapshot) &&
				payloadSnapshot.every((item) => typeof item === 'string')
			) {
				return payloadSnapshot;
			}

			return undefined;
		},
		get files() {
			if (payloadSnapshot === null) {
				return [];
			}

			if (
				Array.isArray(payloadSnapshot) &&
				payloadSnapshot.every((item) => isGlobalInstance(item, 'File'))
			) {
				return payloadSnapshot;
			}

			return undefined;
		},
		formRef,
		register: useCallback((element) => {
			if (!element) {
				inputRef.current = null;
			} else if (isFieldElement(element)) {
				inputRef.current = element;

				// Conform excludes hidden type inputs by default when updating form values
				// Fix that by using the hidden attribute instead
				if (element.type === 'hidden') {
					element.hidden = true;
					element.removeAttribute('type');
				}

				if (element.type === 'checkbox' || element.type === 'radio') {
					// React set the value as empty string incorrectly when the value is undefined
					// This make sure the checkbox value falls back to the default value "on" properly
					// See https://github.com/facebook/react/issues/17590
					const value =
						'value' in optionsRef.current && optionsRef.current.value
							? optionsRef.current.value
							: 'on';

					element.value = value;
				}

				initializeField(element, optionsRef.current);
			} else if (element instanceof HTMLFieldSetElement) {
				inputRef.current = element;
			} else {
				const inputs = Array.from(element);
				const name = inputs[0]?.name ?? '';
				const type = inputs[0]?.type ?? '';

				if (
					!name ||
					!(type === 'checkbox' || type === 'radio') ||
					!inputs.every((input) => input.name === name && input.type === type)
				) {
					throw new Error(
						'You can only register a checkbox or radio group with the same name',
					);
				}

				inputRef.current = inputs;

				if ('defaultValue' in optionsRef.current) {
					for (const input of inputs) {
						initializeField(input, {
							// We will not be uitlizing defaultChecked / value on checkbox / radio group
							defaultValue: optionsRef.current?.defaultValue,
						});
					}
				}
			}
		}, []),
		change: useCallback((value) => {
			if (!eventDispatched.current.change) {
				const element = inputRef.current;
				const isFieldset = element instanceof HTMLFieldSetElement;
				const serializedValue =
					value == null
						? value
						: 'serialize' in optionsRef.current && optionsRef.current.serialize
							? optionsRef.current.serialize(value)
							: value;

				if (isFieldset) {
					// Fieldset mode renders hidden descendant inputs from defaultValue.
					// Flush this update before dispatching events so listeners see the
					// latest form structure in the same input/change cycle.
					// This change supersedes any previous form update, so reactivate the
					// override before rendering its new value.
					hasInternalUpdateSinceChangeRef.current = false;

					// The wrapper distinguishes no override from null / undefined, and
					// its fresh identity reactivates an identical previous value.
					const override = { value: serializedValue };

					structuralOverrideRef.current = override;
					flushSync(() => {
						setStructuralOverride(override);
					});
				}

				if (element) {
					change(element, serializedValue, {
						// Sometimes no change is made on the inputs but done through DOM mutation.
						// But we still want to dispatch the event to notify listeners.
						forceDispatch: isFieldset,
					});
				}
			}

			if (eventDispatched.current.change) {
				clearTimeout(eventDispatched.current.change);
			}

			eventDispatched.current.change = undefined;
		}, []),
		focus: useCallback(() => {
			if (!eventDispatched.current.focus) {
				const element = Array.isArray(inputRef.current)
					? inputRef.current[0]
					: inputRef.current;

				if (element) {
					focus(element);
				}
			}

			if (eventDispatched.current.focus) {
				clearTimeout(eventDispatched.current.focus);
			}

			eventDispatched.current.focus = undefined;
		}, []),
		blur: useCallback(() => {
			if (!eventDispatched.current.blur) {
				const element = Array.isArray(inputRef.current)
					? inputRef.current[0]
					: inputRef.current;

				if (element) {
					blur(element);
				}
			}

			if (eventDispatched.current.blur) {
				clearTimeout(eventDispatched.current.blur);
			}

			eventDispatched.current.blur = undefined;
		}, []),
	};
}

/**
 * A React hook that lets you subscribe to the current `FormData` of a form and derive a custom value from it.
 * The selector runs whenever the form's structure or data changes, and the hook re-renders only when the result is deeply different.
 *
 * Returns `undefined` when the form element is not available (e.g., on SSR or initial client render),
 * unless a `fallback` is provided.
 *
 * See https://conform.guide/api/react/future/useFormData
 *
 * **Example:**
 * ```ts
 * const value = useFormData(
 *   formRef,
 *   formData => formData.get('fieldName') ?? '',
 * );
 * ```
 */
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value>,
	options: UseFormDataOptions<Value> & {
		acceptFiles: true;
		fallback: Value;
	},
): Value;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value>,
	options: UseFormDataOptions & {
		acceptFiles: true;
	},
): Value | undefined;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<URLSearchParams, Value>,
	options: UseFormDataOptions<Value> & {
		acceptFiles?: false;
		fallback: Value;
	},
): Value;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<URLSearchParams, Value>,
	options?: UseFormDataOptions & {
		acceptFiles?: false;
	},
): Value | undefined;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value> | Selector<URLSearchParams, Value>,
	options?: UseFormDataOptions & {
		acceptFiles?: boolean;
		fallback?: Value;
	},
): Value | undefined;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value> | Selector<URLSearchParams, Value>,
	options?: UseFormDataOptions<Value>,
): Value | undefined {
	const acceptFiles = options?.acceptFiles ?? false;
	const snapshotRef = useRef<FormDataSnapshot<Value> | null>(null);

	const value = useSyncExternalStore(
		useCallback(
			(callback) => {
				const formElement = getFormElement(formRef);

				if (formElement) {
					snapshotRef.current = readFormDataSnapshot(
						snapshotRef.current,
						formElement,
						acceptFiles,
					);
				}

				const unsubscribe = observer.onFormUpdate((event) => {
					if (event.target === getFormElement(formRef)) {
						snapshotRef.current = readFormDataSnapshot(
							snapshotRef.current,
							event.target,
							acceptFiles,
							event.submitter,
						);
						callback();
					} else if (event.target === snapshotRef.current?.form) {
						// The form the data came from is no longer the current form,
						// e.g. it was removed. Drop the data so getSnapshot returns
						// the fallback or reads the current form instead.
						snapshotRef.current = null;
						callback();
					}
				});

				return unsubscribe;
			},
			[formRef, acceptFiles],
		),
		() => {
			const formElement = getFormElement(formRef);

			// Return fallback if form is not available
			if (!formElement) {
				return options?.fallback;
			}

			// Read the form again if the data came from another form or file mode,
			// e.g. when the form ID changes before the hook subscribes to the new form
			if (
				snapshotRef.current?.form !== formElement ||
				snapshotRef.current.acceptFiles !== acceptFiles
			) {
				snapshotRef.current = readFormDataSnapshot(
					snapshotRef.current,
					formElement,
					acceptFiles,
				);
			}

			const snapshot = snapshotRef.current;
			const result = select(
				snapshot.data as FormData & URLSearchParams,
				snapshot.value,
			);

			if (
				typeof snapshot.value !== 'undefined' &&
				deepEqual(result, snapshot.value)
			) {
				return snapshot.value;
			}

			snapshot.value = result;

			return result;
		},
		() => options?.fallback,
	);

	return value;
}

type FormDataSnapshot<Value> = {
	form: HTMLFormElement;
	acceptFiles: boolean;
	data: FormData | URLSearchParams;
	value: Value | undefined;
};

function readFormDataSnapshot<Value>(
	previous: FormDataSnapshot<Value> | null,
	form: HTMLFormElement,
	acceptFiles: boolean,
	submitter?: HTMLInputElement | HTMLButtonElement | null,
): FormDataSnapshot<Value> {
	const formData = getFormData(form, submitter);

	return {
		form,
		acceptFiles,
		data: acceptFiles
			? formData
			: new URLSearchParams(
					Array.from(formData).map(([key, value]) => [key, value.toString()]),
				),
		// Keep the previous result only if it was selected from the same form and file mode
		value:
			previous?.form === form && previous.acceptFiles === acceptFiles
				? previous.value
				: undefined,
	};
}

/**
 * useLayoutEffect is client-only.
 * This basically makes it a no-op on server
 */
export const useSafeLayoutEffect =
	typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Keep a mutable ref in sync with the latest value.
 * Useful to avoid stale closures in event handlers or async callbacks.
 */
export function useLatest<Value>(value: Value) {
	const ref = useRef(value);

	useSafeLayoutEffect(() => {
		ref.current = value;
	}, [value]);

	return ref;
}

/**
 * A component that renders hidden base control(s) based on the shape of defaultValue.
 * Used with useControl to sync complex values with form data.
 *
 * **Example:**
 * ```tsx
 * const control = useControl<{ street: string; city: string }>({
 *   defaultValue: { street: '123 Main St', city: 'Anytown' },
 *   parse(payload) {
 * 	   if (
 *       typeof payload === 'object' &&
 *       payload !== null &&
 *       'street' in payload &&
 *       'city' in payload &&
 *       typeof payload.street === 'string' &&
 *       typeof payload.city === 'string'
 *     ) {
 *       return payload;
 *     }
 *
 *     throw new Error('Unexpected payload shape');
 *   },
 * });
 *
 * <BaseControl
 *   type="fieldset"
 *   name="address"
 *   ref={control.register}
 *   defaultValue={control.defaultValue}
 * />
 * ```
 */
export const BaseControl = forwardRef<
	| HTMLInputElement
	| HTMLSelectElement
	| HTMLTextAreaElement
	| HTMLFieldSetElement,
	BaseControlProps
>(function BaseControl(props, ref) {
	function formatValue(value: unknown): string {
		const serialized = defaultSerialize(value);

		if (typeof serialized === 'string') {
			return serialized;
		}

		// null, undefined, File, or array - fallback to empty string
		return '';
	}

	function renderInput(
		name: string,
		value: unknown,
		form: string | undefined,
	): React.ReactNode {
		if (Array.isArray(value)) {
			return value.map((item, index) =>
				renderInput(`${name}[${index}]`, item, form),
			);
		}

		if (isPlainObject(value)) {
			return Object.entries(value).map(([key, val]) =>
				renderInput(`${name}.${key}`, val, form),
			);
		}

		return (
			<input
				key={name}
				name={name}
				defaultValue={formatValue(value)}
				form={form}
			/>
		);
	}

	if (props.type === 'fieldset') {
		const { name, form, defaultValue, hidden = true, ...fieldsetProps } = props;

		return (
			<fieldset
				{...fieldsetProps}
				ref={ref as React.ForwardedRef<HTMLFieldSetElement>}
				name={name}
				form={form}
				hidden={hidden}
			>
				{defaultValue != null ? renderInput(name, defaultValue, form) : null}
			</fieldset>
		);
	}

	if (props.type === 'select') {
		const {
			defaultValue,
			multiple = Array.isArray(defaultValue),
			hidden = true,
			...selectProps
		} = props;

		if (multiple) {
			const defaultOptions = Array.isArray(defaultValue)
				? defaultValue.map(formatValue)
				: [formatValue(defaultValue)];

			return (
				<select
					{...selectProps}
					ref={ref as React.ForwardedRef<HTMLSelectElement>}
					defaultValue={defaultOptions}
					hidden={hidden}
					multiple
				>
					{defaultOptions.map((option, index) => (
						<option key={index} value={option}>
							{option}
						</option>
					))}
				</select>
			);
		}

		const defaultOption = formatValue(defaultValue);

		return (
			<select
				{...selectProps}
				ref={ref as React.ForwardedRef<HTMLSelectElement>}
				defaultValue={defaultOption}
				hidden={hidden}
			>
				{[defaultOption].map((option, index) => (
					<option key={index} value={option}>
						{option}
					</option>
				))}
			</select>
		);
	}

	if (props.type === 'textarea') {
		const { defaultValue, hidden = true, ...textareaProps } = props;

		return (
			<textarea
				{...textareaProps}
				defaultValue={formatValue(defaultValue)}
				ref={ref as React.ForwardedRef<HTMLTextAreaElement>}
				hidden={hidden}
			/>
		);
	}

	if (props.type === 'checkbox' || props.type === 'radio') {
		const {
			defaultValue = 'on',
			value = defaultValue,
			hidden = true,
			...inputProps
		} = props;

		return (
			<input
				{...inputProps}
				ref={ref as React.ForwardedRef<HTMLInputElement>}
				value={value}
				hidden={hidden}
			/>
		);
	}

	const { defaultValue, hidden = true, ...inputProps } = props;

	return (
		<input
			{...inputProps}
			ref={ref as React.ForwardedRef<HTMLInputElement>}
			defaultValue={
				defaultValue !== undefined ? formatValue(defaultValue) : undefined
			}
			hidden={hidden}
		/>
	);
});
