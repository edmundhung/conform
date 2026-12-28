/**
 * PROTOTYPE: framework-free controls and form data, extracted from
 * `useControl` and `useFormData`. See experiments/view-layer-owned-state-plan.md.
 */
import {
	type Flush,
	blur as dispatchBlur,
	change as dispatchChange,
	createGlobalFormsObserver,
	focus as dispatchFocus,
	deepEqual,
	getFormData,
	isFieldElement,
	isGlobalInstance,
} from './base';
import type {
	CheckedControlOptions,
	ControlOptions,
	CustomControlOptions,
	DefaultControlValue,
	StandardControlOptions,
} from './types';
import {
	deriveDefaultPayload,
	initializeField,
	resolveControlPayload,
	resolveFieldsetPayload,
} from './dom';

let observer: ReturnType<typeof createGlobalFormsObserver> | null = null;

/**
 * One observer for the page. Controls and form data subscribers must share it:
 * on a native reset it renders every affected control before telling form data
 * subscribers that the form changed.
 */
function getObserver() {
	observer ??= createGlobalFormsObserver();
	return observer;
}

type FormElementInput =
	| HTMLFormElement
	| string
	| (() => HTMLFormElement | null | undefined);

function resolveForm(formElement: FormElementInput): HTMLFormElement | null {
	if (typeof formElement === 'function') {
		return formElement() ?? null;
	}

	if (typeof formElement === 'string') {
		return typeof document === 'undefined'
			? null
			: document.forms.namedItem(formElement);
	}

	return formElement;
}

/**
 * Reads the form as `FormData` with `acceptFiles`, or as `URLSearchParams`.
 * Typed as both: the `subscribeFormData` overloads pair `acceptFiles` with the
 * data type its listener takes.
 */
function readFormData(
	form: HTMLFormElement,
	acceptFiles: boolean,
	submitter?: HTMLInputElement | HTMLButtonElement | null,
): FormData & URLSearchParams {
	const formData = getFormData(form, submitter);

	return (
		acceptFiles
			? formData
			: new URLSearchParams(
					Array.from(formData).map(([key, value]) => [key, value.toString()]),
				)
	) as FormData & URLSearchParams;
}

/**
 * Calls `listener` with the form's data now and whenever it may have changed:
 * typing, a reset, inputs added or removed, or a submission. It gets `null`
 * when the form isn't on the page (anymore).
 *
 * Files are left out (`URLSearchParams`) unless `acceptFiles` is set (`FormData`).
 */
export function subscribeFormData(
	formElement: FormElementInput,
	listener: (data: URLSearchParams | null) => void,
	options?: {
		acceptFiles?: false | undefined;
		signal?: AbortSignal | undefined;
	},
): () => void;
export function subscribeFormData(
	formElement: FormElementInput,
	listener: (data: FormData | null) => void,
	options: { acceptFiles: true; signal?: AbortSignal | undefined },
): () => void;
export function subscribeFormData(
	formElement: FormElementInput,
	listener: (data: FormData | URLSearchParams | null) => void,
	options?: {
		acceptFiles?: boolean | undefined;
		signal?: AbortSignal | undefined;
	},
): () => void;
export function subscribeFormData(
	formElement: FormElementInput,
	listener: (data: (FormData & URLSearchParams) | null) => void,
	options: {
		acceptFiles?: boolean | undefined;
		signal?: AbortSignal | undefined;
	} = {},
): () => void {
	const acceptFiles = options.acceptFiles ?? false;

	if (options.signal?.aborted) {
		return () => {};
	}

	// The form the last data came from
	let lastForm = resolveForm(formElement);

	listener(lastForm ? readFormData(lastForm, acceptFiles) : null);

	const unsubscribe = getObserver().onFormUpdate((event) => {
		const form = resolveForm(formElement);

		if (event.target === form) {
			lastForm = form;
			listener(readFormData(form, acceptFiles, event.submitter));
		} else if (event.target === lastForm) {
			// The form the data came from is no longer the current form, e.g. it was removed
			lastForm = null;
			listener(null);
		}
	});

	options.signal?.addEventListener('abort', unsubscribe, { once: true });

	return unsubscribe;
}

type ControlElement =
	| HTMLInputElement
	| HTMLSelectElement
	| HTMLTextAreaElement
	| HTMLFieldSetElement
	| Array<HTMLInputElement>;

function getForm(element: ControlElement): HTMLFormElement | null {
	return Array.isArray(element)
		? (element[0]?.form ?? null)
		: (element.form ?? null);
}

export type ControlSnapshot<DefaultValue = unknown, Payload = unknown> = {
	/**
	 * The value the base control(s) hold, read from the page. Parsed with
	 * `parse` if given.
	 */
	readonly payload: Payload | null | undefined;
	/**
	 * What to render the base control(s) with: the `defaultValue` option, or for
	 * a fieldset the value `change()` set, until the form replaces its values.
	 */
	readonly defaultValue: DefaultValue | null | undefined;
	/** The value `change()` set on a fieldset, if it's still shown */
	readonly draft: { value: DefaultValue | null | undefined } | null;
	/** The payload as a string, if it is one */
	readonly value: string | undefined;
	/** Whether a checkbox or radio is checked */
	readonly checked: boolean | undefined;
	/** The payload as a list of strings, e.g. a multi-select */
	readonly options: string[] | undefined;
	/** The payload as a list of files */
	readonly files: File[] | undefined;
};

export type ControlInstance<
	Value = unknown,
	DefaultValue = Value,
	Payload = unknown,
> = {
	/**
	 * Connects the base control: an `<input>`, `<select>`, `<textarea>`,
	 * `<fieldset>`, or checkboxes / radios sharing a name.
	 */
	register(
		element:
			| HTMLInputElement
			| HTMLSelectElement
			| HTMLTextAreaElement
			| HTMLFieldSetElement
			| HTMLCollectionOf<HTMLInputElement>
			| NodeListOf<HTMLInputElement>
			| Array<HTMLInputElement>
			| null
			| undefined,
	): void;
	/** Calls `listener` when the snapshot changes */
	subscribe(
		listener: () => void,
		options?: { signal?: AbortSignal | undefined },
	): () => void;
	/**
	 * The same object until something changes. A view layer that renders with
	 * options it hasn't committed yet (React) passes them as `controlOptions`.
	 */
	getSnapshot(options?: {
		controlOptions?: ControlOptions | undefined;
	}): ControlSnapshot<DefaultValue, Payload>;
	/**
	 * Sets the value and dispatches `input` and `change` from the base control.
	 * For a fieldset, the library renders the new value through `flush` first;
	 * a promise is returned if that renders later.
	 */
	change(value: Value | null): void | Promise<void>;
	/** Dispatches `focus` and `focusin`, without moving focus */
	focus(): void;
	/** Dispatches `blur` and `focusout`, without moving focus */
	blur(): void;
	/** The form of the registered base control */
	readonly form: HTMLFormElement | null;
};

export type CreateControlOptions = {
	/**
	 * Renders an update right away, e.g. React's `flushSync`. See `createControl`.
	 */
	flush?: Flush | undefined;
};

/**
 * Connects a custom input to a base control, so it takes part in the form like
 * a native input: its value is submitted, and validation runs on its events.
 *
 * `flush` renders an update right away, e.g. React's `flushSync`. It is only
 * needed for fieldsets, whose hidden inputs the library renders from
 * `defaultValue`. Without it, subscribers are expected to update the page
 * synchronously.
 */
export function createControl<Value, DefaultValue>(
	controlOptions:
		| CustomControlOptions<Value, DefaultValue>
		| (() => CustomControlOptions<Value, DefaultValue>),
	options?: CreateControlOptions,
): ControlInstance<Value, DefaultValue, Value>;
export function createControl<Value extends DefaultControlValue>(
	controlOptions?:
		| StandardControlOptions<Value>
		| (() => StandardControlOptions<Value>),
	options?: CreateControlOptions,
): ControlInstance<Value>;
export function createControl(
	controlOptions: CheckedControlOptions | (() => CheckedControlOptions),
	options?: CreateControlOptions,
): ControlInstance<boolean, string>;
export function createControl(
	controlOptions: ControlOptions | (() => ControlOptions),
	options?: CreateControlOptions,
): ControlInstance;
export function createControl(
	controlOptions: ControlOptions | (() => ControlOptions) = {},
	{ flush = (update) => update() }: CreateControlOptions = {},
): ControlInstance<unknown, unknown, unknown> {
	const getOptions = () =>
		typeof controlOptions === 'function' ? controlOptions() : controlOptions;
	const listeners = new Set<() => void>();
	const dispatched: {
		change?: number | undefined;
		focus?: number | undefined;
		blur?: number | undefined;
	} = {};
	let element: ControlElement | null = null;
	// The value `change()` set on a fieldset. A new object each time, so an
	// identical value still counts as a change.
	let draft: { value: unknown } | null = null;
	let snapshot: ControlSnapshot | null = null;
	let rawPayload: unknown;
	// The last default value handed out. Kept while equal, so a view layer can
	// tell whether to render the base control again by comparing references.
	let defaultValue: unknown;
	let stopListening: (() => void) | null = null;

	const isFieldset = (target: unknown): target is HTMLFieldSetElement =>
		isGlobalInstance(target, 'HTMLFieldSetElement');
	const contains = (target: unknown) =>
		Array.isArray(element)
			? element.some((item) => item === target)
			: target instanceof Node && element !== null && element.contains(target);

	function notify() {
		for (const listener of Array.from(listeners)) {
			listener();
		}
	}

	function getDraft() {
		return isFieldset(element) ? draft : null;
	}

	function getDefaultValue(options: ControlOptions = getOptions()) {
		const current = getDraft();
		const next = current ? current.value : deriveDefaultPayload(options);

		if (!deepEqual(next, defaultValue)) {
			defaultValue = next;
		}

		return defaultValue;
	}

	function createSnapshot(
		payload: unknown,
		currentDraft: { value: unknown } | null,
	): ControlSnapshot {
		// `defaultValue` reads the draft at the time of reading
		return {
			get payload() {
				const options = getOptions();

				if (payload != null && 'parse' in options) {
					try {
						return options.parse(payload);
					} catch (error) {
						let payloadText = '';

						try {
							payloadText = JSON.stringify(payload, null, 2);
						} catch {
							payloadText = '<unserializable payload>';
						}

						throw new Error(
							`Failed to parse the payload. Received ${payloadText}.`,
							{ cause: error },
						);
					}
				}

				return payload;
			},
			get defaultValue() {
				return getDefaultValue();
			},
			draft: currentDraft,
			get value() {
				if (payload === null) {
					return '';
				}

				return typeof payload === 'string' ? payload : undefined;
			},
			get checked() {
				if (payload === null) {
					return false;
				}

				const options = getOptions();
				const value =
					'value' in options && options.value ? options.value : 'on';

				return payload === value ? true : undefined;
			},
			get options() {
				if (payload === null) {
					return [];
				}

				return Array.isArray(payload) &&
					payload.every((item) => typeof item === 'string')
					? payload
					: undefined;
			},
			get files() {
				if (payload === null) {
					return [];
				}

				return Array.isArray(payload) &&
					payload.every((item) => isGlobalInstance(item, 'File'))
					? payload
					: undefined;
			},
		};
	}

	function markDispatched(type: 'change' | 'focus' | 'blur') {
		const timer = dispatched[type];

		if (timer) {
			clearTimeout(timer);
		}

		dispatched[type] = window.setTimeout(() => {
			dispatched[type] = undefined;
		});
	}

	function clearDispatched(type: 'change' | 'focus' | 'blur') {
		const timer = dispatched[type];

		if (timer) {
			clearTimeout(timer);
		}

		dispatched[type] = undefined;
	}

	function listen() {
		const forms = getObserver();
		const stops = [
			forms.onFieldUpdate((event) => {
				if (contains(event.target)) {
					notify();
				}
			}),
			// The form replaced its values (a reset, a target value or a new key): the
			// fieldset shows the `defaultValue` option again
			forms.onInternalUpdate((event) => {
				if (isFieldset(element) && event.target === element.form && draft) {
					draft = null;
					notify();
				}
			}),
			// A native reset restores each hidden input to its own default, which is
			// the draft itself. Drop the draft once the reset is done, unless
			// `change()` replaced it or the fieldset moved in the meantime.
			forms.onFormReset(
				(event) => {
					const fieldset = element;
					const current = draft;

					if (
						current === null ||
						!isFieldset(fieldset) ||
						event.target !== fieldset.form
					) {
						return;
					}

					return () => {
						if (
							draft === current &&
							element === fieldset &&
							fieldset.form === event.target
						) {
							draft = null;
							notify();
						}
					};
				},
				{ flush },
			),
		];

		// Remember events the browser dispatched, so `change()`, `focus()` and
		// `blur()` called from their handlers don't dispatch them again
		const handlers = {
			input: (event: Event) => {
				if (contains(event.target)) {
					markDispatched('change');
				}
			},
			focusin: (event: Event) => {
				if (contains(event.target)) {
					markDispatched('focus');
					getOptions().onFocus?.();
				}
			},
			focusout: (event: Event) => {
				if (contains(event.target)) {
					markDispatched('blur');
				}
			},
		};

		for (const [type, handler] of Object.entries(handlers)) {
			document.addEventListener(type, handler, true);
		}

		return () => {
			for (const stop of stops) {
				stop();
			}

			for (const [type, handler] of Object.entries(handlers)) {
				document.removeEventListener(type, handler, true);
			}
		};
	}

	function readSnapshot(controlOptions?: ControlOptions) {
		const currentDraft = getDraft();
		const payload =
			currentDraft !== null && isFieldset(element)
				? // The hidden inputs may not show the draft yet, e.g. while
					// `change()` renders it, or when the library updated them in place
					resolveFieldsetPayload(currentDraft.value, element.name)
				: element
					? resolveControlPayload(element)
					: getDefaultValue(controlOptions);

		if (
			snapshot === null ||
			snapshot.draft !== currentDraft ||
			!deepEqual(rawPayload, payload)
		) {
			rawPayload = payload;
			snapshot = createSnapshot(payload, currentDraft);
		}

		return snapshot;
	}

	function connect(target: ControlElement | null) {
		if (target === null) {
			element = null;
			return;
		}

		if (isFieldElement(target)) {
			const options = getOptions();

			element = target;

			// Conform leaves hidden inputs alone when it updates form values.
			// Use the hidden attribute instead.
			if (target.type === 'hidden') {
				target.hidden = true;
				target.removeAttribute('type');
			}

			if (target.type === 'checkbox' || target.type === 'radio') {
				// Some libraries (e.g. React) set an empty value when it's undefined.
				// Make sure the value falls back to "on" like the browser default.
				target.value =
					'value' in options && options.value ? options.value : 'on';
			}

			initializeField(target, options);
		} else if (isFieldset(target)) {
			if (!target.name) {
				throw new Error(
					'A fieldset base control needs a name, e.g. <fieldset name="address">',
				);
			}

			element = target;
		} else {
			const inputs = target;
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

			element = inputs;

			const options = getOptions();

			if ('defaultValue' in options) {
				for (const input of inputs) {
					initializeField(input, { defaultValue: options.defaultValue });
				}
			}
		}
	}

	return {
		register(target) {
			const next =
				!target || isFieldElement(target) || isFieldset(target)
					? (target ?? null)
					: Array.from(target);

			const current = element;

			// Registering the same element again changes nothing
			if (
				next === current ||
				(Array.isArray(next) &&
					Array.isArray(current) &&
					next.length === current.length &&
					next.every((input, index) => input === current[index]))
			) {
				return;
			}

			connect(next);
		},

		subscribe(listener, { signal } = {}) {
			if (signal?.aborted) {
				return () => {};
			}

			listeners.add(listener);
			stopListening ??= listen();

			const unsubscribe = () => {
				if (!listeners.delete(listener) || listeners.size > 0) {
					return;
				}

				stopListening?.();
				stopListening = null;
			};

			signal?.addEventListener('abort', unsubscribe, { once: true });

			return unsubscribe;
		},

		getSnapshot({ controlOptions } = {}) {
			return readSnapshot(controlOptions);
		},

		change(value) {
			let rendered: void | Promise<void> = undefined;

			if (!dispatched.change) {
				const target = element;
				const options = getOptions();
				const serializedValue =
					value == null
						? value
						: 'serialize' in options && options.serialize
							? options.serialize(value as never)
							: value;
				const dispatch = () => {
					if (target) {
						dispatchChange(target, serializedValue, {
							// A fieldset's inputs were re-rendered rather than changed,
							// but listeners still need the events
							forceDispatch: isFieldset(target),
						});
					}

					// Those events were ours, not the browser's. After an async render,
					// the next `change()` may come before the mark would expire.
					clearDispatched('change');
				};

				if (isFieldset(target)) {
					// Render the new hidden inputs before dispatching the events, so
					// listeners read the new value
					draft = { value: serializedValue };
					rendered = flush(notify);
				}

				rendered =
					rendered instanceof Promise ? rendered.then(dispatch) : dispatch();
			}

			clearDispatched('change');

			return rendered;
		},

		focus() {
			if (!dispatched.focus) {
				const target = Array.isArray(element) ? element[0] : element;

				if (target) {
					dispatchFocus(target);
				}
			}

			clearDispatched('focus');
		},

		blur() {
			if (!dispatched.blur) {
				const target = Array.isArray(element) ? element[0] : element;

				if (target) {
					dispatchBlur(target);
				}
			}

			clearDispatched('blur');
		},

		get form() {
			return element ? getForm(element) : null;
		},
	};
}
