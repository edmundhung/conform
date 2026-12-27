import { formatPath, getPathValue, getRelativePath } from './formdata';
import { invariant } from './util';

/**
 * Element that user can interact with,
 * includes `<input>`, `<select>` and `<textarea>`.
 */
export type FieldElement =
	| HTMLInputElement
	| HTMLSelectElement
	| HTMLTextAreaElement;

/**
 * Form Control element. It can either be a submit button or a submit input.
 */
export type Submitter = HTMLInputElement | HTMLButtonElement;

const CONFORM_INTERNAL_EVENT = 'conform:internal';

export function dispatchInternalUpdateEvent(form: HTMLFormElement): void {
	form.dispatchEvent(new Event(CONFORM_INTERNAL_EVENT));
}

export function isInputElement(element: Element): element is HTMLInputElement {
	return element.tagName === 'INPUT';
}

export function isSelectElement(
	element: Element,
): element is HTMLSelectElement {
	return element.tagName === 'SELECT';
}

export function isTextAreaElement(
	element: Element,
): element is HTMLTextAreaElement {
	return element.tagName === 'TEXTAREA';
}

/**
 * A type guard to checks if the element is a submitter element.
 * A submitter element is either an input or button element with type submit.
 */
export function isSubmitter(
	element: HTMLElement,
): element is HTMLInputElement | HTMLButtonElement {
	return 'type' in element && element.type === 'submit';
}

/**
 * A type guard to check if the provided element is a field element, which
 * is a form control excluding submit, button and reset type.
 */
export function isFieldElement(element: unknown): element is FieldElement {
	if (element instanceof Element) {
		if (isInputElement(element)) {
			return (
				element.type !== 'submit' &&
				element.type !== 'button' &&
				element.type !== 'reset'
			);
		}

		if (isSelectElement(element) || isTextAreaElement(element)) {
			return true;
		}
	}

	return false;
}

export function isGlobalInstance<
	ClassName extends {
		[K in keyof typeof globalThis]: (typeof globalThis)[K] extends new (
			...args: any
		) => any
			? K
			: never;
	}[keyof typeof globalThis],
>(
	obj: unknown,
	className: ClassName,
): obj is InstanceType<(typeof globalThis)[ClassName]> {
	const Ctor = globalThis[className];
	return typeof Ctor === 'function' && obj instanceof Ctor;
}

/**
 * Resolves the action from the submit event
 * with respect to the submitter `formaction` attribute.
 */
export function getFormAction(event: SubmitEvent): string {
	const form = event.target as HTMLFormElement;
	const submitter = event.submitter as Submitter | null;

	return (
		submitter?.getAttribute('formaction') ??
		form.getAttribute('action') ??
		`${location.pathname}${location.search}`
	);
}

/**
 * Resolves the encoding type from the submit event
 * with respect to the submitter `formenctype` attribute.
 */
export function getFormEncType(
	event: SubmitEvent,
): 'application/x-www-form-urlencoded' | 'multipart/form-data' {
	const form = event.target as HTMLFormElement;
	const submitter = event.submitter as Submitter | null;
	const encType = submitter?.getAttribute('formenctype') ?? form.enctype;

	if (encType === 'multipart/form-data') {
		return encType;
	}

	return 'application/x-www-form-urlencoded';
}

/**
 * Resolves the method from the submit event
 * with respect to the submitter `formmethod` attribute.
 */
export function getFormMethod(
	event: SubmitEvent,
): 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' {
	const form = event.target as HTMLFormElement;
	const submitter = event.submitter as Submitter | null;
	const method = (
		submitter?.getAttribute('formmethod') ?? form.getAttribute('method')
	)?.toUpperCase();

	switch (method) {
		case 'POST':
		case 'PUT':
		case 'PATCH':
		case 'DELETE':
			return method;
	}

	return 'GET';
}

/**
 * Trigger a form submit event with an optional submitter.
 * If the submitter is not mounted, it will be appended to the form and removed after submission.
 */
export function requestSubmit(
	form: HTMLFormElement | null | undefined,
	submitter: HTMLElement | null,
): void {
	invariant(form != null, 'Form element is required to trigger submission.');
	invariant(
		submitter === null || isSubmitter(submitter),
		'Submitter must be a button or input element or null.',
	);
	invariant(
		submitter === null || submitter.form === form,
		'Submitter must be associated with the form.',
	);

	if (typeof form.requestSubmit === 'function') {
		form.requestSubmit(submitter);
	} else if (submitter) {
		submitter.click();
	} else {
		const submitButton = document.createElement('button');

		submitButton.hidden = true;

		form.appendChild(submitButton);
		submitButton.click();
		form.removeChild(submitButton);
	}
}

/**
 * Triggers form submission with an intent value using a temporary submitter.
 */
export function requestIntent(
	formElement: HTMLFormElement,
	intentName: string,
	intentValue: string,
): void {
	const document = formElement.ownerDocument;
	const submitter = document.createElement('button');
	const formId = formElement.getAttribute('id');
	let container: Node = formElement;

	submitter.name = intentName;
	submitter.value = intentValue;
	submitter.hidden = true;
	submitter.formNoValidate = true;

	if (formId) {
		const root = formElement.getRootNode();

		// Keep the temporary submitter outside forms with an ID so its removal does
		// not disrupt focus management in modal dialogs during blur validation.
		// See https://github.com/edmundhung/conform/issues/783
		container = root === document ? document.body : root;
		submitter.setAttribute('form', formId);
	}

	container.appendChild(submitter);

	try {
		requestSubmit(formElement, submitter);
	} finally {
		submitter.remove();
	}
}

export function createFileList(value: File | File[]): FileList {
	const dataTransfer = new DataTransfer();

	if (Array.isArray(value)) {
		for (const file of value) {
			dataTransfer.items.add(file);
		}
	} else {
		dataTransfer.items.add(value);
	}

	return dataTransfer.files;
}

type InputCallback = (event: {
	type: 'input' | 'reset' | 'mutation';
	target: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
}) => void;

type FormUpdateEvent = {
	type: 'submit' | 'input' | 'reset' | 'mutation';
	target: HTMLFormElement;
	submitter?: Submitter | null;
};

type FormCallback = (event: Readonly<FormUpdateEvent>) => void;

type InternalUpdateEvent = {
	target: HTMLFormElement;
};

type InternalCallback = (event: InternalUpdateEvent) => void;

type ResetCallback = (event: {
	target: HTMLFormElement;
}) => (() => void) | void;

type PendingReset = {
	count: number;
	applied: boolean;
	mutated: boolean;
};

/**
 * Calls every function even if some throw, then rethrows the first error.
 */
function callEach<T>(items: Iterable<T>, fn: (item: T) => void): void {
	let failure: { error: unknown } | null = null;

	for (const item of items) {
		try {
			fn(item);
		} catch (error) {
			failure ??= { error };
		}
	}

	if (failure) {
		throw failure.error;
	}
}

export function createGlobalFormsObserver(options?: {
	/**
	 * Runs the updates returned by reset callbacks together, e.g. with React's
	 * flushSync, so form and field listeners read the form after all of them.
	 */
	batchResetUpdates?: (updates: () => void) => void;
}) {
	const inputListeners = new Set<InputCallback>();
	const formListeners = new Set<FormCallback>();
	const internalListeners = new Set<InternalCallback>();
	const resetListeners = new Set<ResetCallback>();
	const pendingInputs = new Map<HTMLFormElement, boolean>();
	// Resets dispatched but not yet handled, per form, whether any of them was
	// not canceled, and whether a mutation notification is waiting for them
	const pendingResets = new Map<HTMLFormElement, PendingReset>();

	let cleanup: (() => void) | null = null;

	function initialize() {
		const observer = new MutationObserver(handleMutation);
		observer.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeOldValue: true,
			attributeFilter: ['form', 'name', 'data-conform'],
		});

		document.addEventListener('input', handleInput);
		// Capturing on the window sees the reset even if another listener stops it
		window.addEventListener('reset', handleReset, true);
		document.addEventListener(CONFORM_INTERNAL_EVENT, handleInternal, true);
		document.addEventListener('submit', handleSubmit, true);

		return () => {
			document.removeEventListener('input', handleInput);
			window.removeEventListener('reset', handleReset, true);
			document.removeEventListener(
				CONFORM_INTERNAL_EVENT,
				handleInternal,
				true,
			);
			document.removeEventListener('submit', handleSubmit, true);
			observer.disconnect();
		};
	}

	function notifyForm(event: FormUpdateEvent) {
		callEach(formListeners, (callback) => callback(event));
	}

	function flushInputs(form: HTMLFormElement) {
		const changed = pendingInputs.get(form);
		pendingInputs.delete(form);
		if (changed) {
			notifyForm({ type: 'input', target: form });
		}
	}

	function handleInput(event: Event) {
		const target = event.target;

		if (isFieldElement(target)) {
			try {
				callEach(inputListeners, (callback) =>
					callback({ type: 'input', target }),
				);
			} catch (error) {
				queueMicrotask(() => {
					throw error;
				});
			}

			const form = target.form;
			if (form && pendingInputs.has(form)) {
				pendingInputs.set(form, true);
			} else if (form) {
				notifyForm({ type: 'input', target: form });
			}
		}
	}

	function handleReset(event: Event) {
		const form = event.target;

		if (form instanceof HTMLFormElement) {
			const updates: Array<[ResetCallback, () => void]> = [];
			const pending = pendingResets.get(form) ?? {
				count: 0,
				applied: false,
				mutated: false,
			};

			pending.count++;
			pendingResets.set(form, pending);

			// Reset event is fired before the form is reset, so we need to wait for the next tick.
			// The timer is set first so a throwing callback can't leave the reset pending.
			setTimeout(() => {
				pending.count--;

				try {
					if (!event.defaultPrevented && updates.length > 0) {
						const batch =
							options?.batchResetUpdates ?? ((run: () => void) => run());

						batch(() => {
							callEach(updates, ([callback, update]) => {
								// Skip the update if its callback has been removed since
								if (resetListeners.has(callback)) {
									update();
								}
							});
						});
					}
				} finally {
					if (!event.defaultPrevented) {
						pending.applied = true;
					}

					notifyReset(form, pending);
				}
			});

			// Let every callback prepare its update, even if an earlier one throws
			callEach(resetListeners, (callback) => {
				const update = callback({ target: form });

				if (update) {
					updates.push([callback, update]);
				}
			});
		}
	}

	function notifyReset(form: HTMLFormElement, pending: PendingReset) {
		// Notify once, after the updates of every pending reset of this form,
		// so listeners never read a form that a later reset has not caught up with
		if (pending.count > 0) {
			return;
		}

		pendingResets.delete(form);

		const notifications: Array<() => void> = [];

		// Report the mutations held back meanwhile, then the reset
		if (pending.mutated) {
			const event: FormUpdateEvent = { type: 'mutation', target: form };
			for (const callback of formListeners) {
				notifications.push(() => callback(event));
			}
		}

		if (pending.applied) {
			const event: FormUpdateEvent = { type: 'reset', target: form };
			for (const callback of formListeners) {
				notifications.push(() => callback(event));
			}
			for (const target of form.elements) {
				if (isFieldElement(target)) {
					for (const callback of inputListeners) {
						notifications.push(() => callback({ type: 'reset', target }));
					}
				}
			}
		}

		// A throwing listener must not keep the others from being notified
		callEach(notifications, (notify) => notify());
	}

	function handleSubmit(event: SubmitEvent) {
		const target = event.target;
		const submitter = event.submitter as HTMLInputElement | HTMLButtonElement;
		if (target instanceof HTMLFormElement) {
			notifyForm({ type: 'submit', target, submitter });
		}
	}

	function handleInternal(event: Event) {
		const target = event.target;

		if (target instanceof HTMLFormElement) {
			internalListeners.forEach((callback) => callback({ target }));
		}
	}

	function getAssociatedFormElement(
		formId: string | null,
		node: Node,
	): HTMLFormElement | null {
		if (formId !== null) {
			return document.forms.namedItem(formId);
		}

		if (node instanceof Element) {
			return node.closest('form');
		}

		return null;
	}

	function handleMutation(mutations: MutationRecord[]) {
		const seenForms = new Set<HTMLFormElement>();
		const seenInputs = new Set<
			HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
		>();

		const collectInputs = (node: Node) => {
			if (isFieldElement(node)) {
				return [node];
			}

			return node instanceof Element
				? Array.from(
						node.querySelectorAll<
							HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
						>('input,select,textarea'),
					)
				: [];
		};

		const collectForms = (node: Node) => {
			if (node instanceof HTMLFormElement) {
				return [node];
			}

			return node instanceof Element
				? Array.from(node.querySelectorAll<HTMLFormElement>('form'))
				: [];
		};

		for (const mutation of mutations) {
			switch (mutation.type) {
				case 'childList': {
					const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
					for (const node of nodes) {
						for (const form of collectForms(node)) {
							seenForms.add(form);
						}

						for (const input of collectInputs(node)) {
							seenInputs.add(input);

							const form =
								input.form ??
								getAssociatedFormElement(
									input.getAttribute('form'),
									mutation.target,
								);

							if (form) {
								seenForms.add(form);
							}
						}
					}
					break;
				}
				case 'attributes': {
					if (isFieldElement(mutation.target)) {
						seenInputs.add(mutation.target);

						if (mutation.target.form) {
							seenForms.add(mutation.target.form);
						}

						if (mutation.attributeName === 'form') {
							const oldForm = getAssociatedFormElement(
								mutation.oldValue,
								mutation.target,
							);

							if (oldForm) {
								seenForms.add(oldForm);
							}
						}
					}
					break;
				}
			}
		}

		for (const target of seenForms) {
			const pending = pendingResets.get(target);

			// Reset updates may still be catching up with the form, e.g. one
			// fieldset is rebuilt while another waits for a later reset. Report
			// the mutation once the pending resets are done instead.
			if (pending) {
				pending.mutated = true;
				continue;
			}

			notifyForm({ type: 'mutation', target });
		}
		for (const target of seenInputs) {
			inputListeners.forEach((callback) => {
				callback({ type: 'mutation', target });
			});
		}
	}

	return {
		batchInputs(form: HTMLFormElement, update: () => void) {
			if (!formListeners.size || pendingInputs.has(form)) {
				return update();
			}

			pendingInputs.set(form, false);
			try {
				update();
			} catch (updateError) {
				try {
					flushInputs(form);
				} catch (listenerError) {
					throw new AggregateError(
						[updateError, listenerError],
						'Form update and notification failed',
					);
				}
				throw updateError;
			}
			flushInputs(form);
		},
		onFieldUpdate(callback: InputCallback) {
			cleanup = cleanup ?? initialize();
			inputListeners.add(callback);
			return () => {
				inputListeners.delete(callback);
			};
		},
		onFormUpdate(callback: FormCallback) {
			cleanup = cleanup ?? initialize();
			formListeners.add(callback);
			return () => {
				formListeners.delete(callback);
			};
		},
		onInternalUpdate(callback: InternalCallback) {
			cleanup = cleanup ?? initialize();
			internalListeners.add(callback);
			return () => {
				internalListeners.delete(callback);
			};
		},
		/**
		 * Calls the callback while a reset event is dispatched, before the browser
		 * resets the form. The update it returns runs once the reset is done and
		 * was not canceled, before form and field listeners are notified.
		 */
		onFormReset(callback: ResetCallback) {
			cleanup = cleanup ?? initialize();
			resetListeners.add(callback);
			return () => {
				resetListeners.delete(callback);
			};
		},
		dispose() {
			cleanup?.();
			cleanup = null;
			inputListeners.clear();
			formListeners.clear();
			internalListeners.clear();
			resetListeners.clear();
		},
	};
}

export function isCheckboxGroup(
	element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
): boolean {
	if (element.type === 'checkbox') {
		for (const input of element.form?.elements ?? []) {
			if (
				input instanceof HTMLInputElement &&
				input !== element &&
				input.type === 'checkbox' &&
				input.name === element.name
			) {
				return true;
			}
		}
	}

	return false;
}

/**
 * Change the value of the given field element.
 * Dispatches both `input` and `change` events only if the value is changed.
 */
export function change(
	element:
		| HTMLInputElement
		| HTMLSelectElement
		| HTMLTextAreaElement
		| HTMLFieldSetElement
		| Array<HTMLInputElement>,
	value: unknown,
	options?: {
		preventDefault?: boolean;
		forceDispatch?: boolean;
	},
): boolean {
	let isChanged = false;

	if (element instanceof HTMLFieldSetElement || Array.isArray(element)) {
		let baseName: string;
		let inputs: Element[];
		let preventDefault: boolean;

		if (Array.isArray(element)) {
			baseName = element[0]?.name ?? '';
			inputs = element;
			preventDefault = false;
		} else {
			baseName = element.name;
			inputs = Array.from(element.elements);
			preventDefault = true;
		}

		for (const input of inputs) {
			if (isFieldElement(input)) {
				const path = getRelativePath(input.name, baseName);

				if (path) {
					const name = formatPath(path);
					const pathValue = value === null ? value : getPathValue(value, name);
					const isInputChanged = change(
						input,
						isCheckboxGroup(input) && Array.isArray(pathValue)
							? pathValue.includes(input.value)
							: pathValue,
						{
							preventDefault,
						},
					);

					isChanged ||= isInputChanged;
				}
			}
		}
	} else {
		// The value should be set to the element before dispatching the event
		isChanged = updateField(element, {
			value:
				typeof value === 'boolean' ? (value ? element.value : null) : value,
		});
	}

	if (element instanceof Element && (isChanged || options?.forceDispatch)) {
		const inputEvent = new InputEvent('input', {
			bubbles: true,
			cancelable: true,
		});
		const changeEvent = new Event('change', {
			bubbles: true,
			cancelable: true,
		});

		if (options?.preventDefault) {
			inputEvent.preventDefault();
			changeEvent.preventDefault();
		}

		// Dispatch input event with the updated input value
		element.dispatchEvent(inputEvent);
		// Dispatch change event (necessary for select to update the selected option)
		element.dispatchEvent(changeEvent);
	}

	return isChanged;
}

/**
 * Dispatches focus and focusin events on the given element.
 */
export function focus(element: Element): void {
	// Only focusin event will be bubbled
	element.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
	element.dispatchEvent(new FocusEvent('focus'));
}

/**
 * Dispatches blur and focusout events on the given element.
 */
export function blur(element: Element): void {
	// Only focusout event will be bubbled
	element.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
	element.dispatchEvent(new FocusEvent('blur'));
}

export function normalizeStringValues(value: unknown): string[] | undefined {
	if (typeof value === 'undefined') return undefined;
	if (value === null) return [];
	if (typeof value === 'string') return [value];
	if (Array.isArray(value) && value.every((v) => typeof v === 'string')) {
		return Array.from(value);
	}

	throw new Error('Expected string or string[] value for string based input');
}

export function normalizeFileValues(value: unknown): File[] | undefined {
	if (typeof value === 'undefined') return undefined;
	if (value === null) return [];
	if (isGlobalInstance(value, 'File'))
		return value.name === '' && value.size === 0 ? [] : [value];
	if (isGlobalInstance(value, 'FileList')) return Array.from(value);
	if (
		Array.isArray(value) &&
		value.every((item) => isGlobalInstance(item, 'File'))
	) {
		return value;
	}

	throw new Error('Expected File, FileList or File[] for file input');
}

/**
 * Updates the DOM element with the provided value and defaultValue.
 * If the value or defaultValue is undefined, it will keep the current value instead
 */
export function updateField(
	element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
	options: {
		value?: unknown;
		defaultValue?: unknown;
	},
): boolean {
	let isChanged = false;

	if (isInputElement(element)) {
		switch (element.type) {
			case 'file': {
				const files = normalizeFileValues(options.value);
				const currentFiles = Array.from(element.files ?? []);

				if (
					files &&
					(files.length !== currentFiles.length ||
						files.some((file, i) => file !== currentFiles[i]))
				) {
					element.files = createFileList(files);
					isChanged = true;
				}

				return isChanged;
			}
			case 'checkbox':
			case 'radio': {
				const value = normalizeStringValues(options.value);
				const defaultValue = normalizeStringValues(options.defaultValue);

				if (value) {
					const checked = value.includes(element.value);

					if (checked !== element.checked) {
						if (element.type === 'checkbox' || checked) {
							// Simulate a click to update the checked state
							element.click();
						}

						isChanged = true;
					}

					element.checked = checked;
				}

				if (defaultValue) {
					element.defaultChecked = defaultValue.includes(element.value);
				}

				return isChanged;
			}
		}
	} else if (isSelectElement(element)) {
		const value = normalizeStringValues(options.value);
		const defaultValue = normalizeStringValues(options.defaultValue);
		const shouldUnselect = value && value.length === 0;

		for (const option of element.options) {
			if (value) {
				const index = value.indexOf(option.value);
				const selected = index > -1;

				// Update the selected state of the option
				if (option.selected !== selected) {
					option.selected = selected;
					isChanged = true;
				}

				// Remove the option from the value array
				if (selected) {
					value.splice(index, 1);
				}
			}
			if (defaultValue) {
				const index = defaultValue.indexOf(option.value);
				const selected = index > -1;

				// Update the selected state of the option
				if (option.defaultSelected !== selected) {
					option.defaultSelected = selected;
				}

				// Remove the option from the defaultValue array
				if (selected) {
					defaultValue.splice(index, 1);
				}
			}
		}

		// We have already removed all selected options from the value and defaultValue array at this point
		const missingOptions = new Set([...(value ?? []), ...(defaultValue ?? [])]);

		for (const optionValue of missingOptions) {
			element.options.add(
				new Option(
					optionValue,
					optionValue,
					defaultValue?.includes(optionValue),
					value?.includes(optionValue),
				),
			);
			isChanged = true;
		}

		// If the select element is not multiple and the value is an empty array, unset the selected index
		// This is to prevent the select element from showing the first option as selected
		if (shouldUnselect && element.selectedIndex !== -1) {
			element.selectedIndex = -1;
			isChanged = true;
		}
		return isChanged;
	}

	const value = normalizeStringValues(options.value);
	const defaultValue = normalizeStringValues(options.defaultValue);

	if (value) {
		const inputValue = value[0] ?? '';

		if (element.value !== inputValue) {
			/**
			 * Triggering react custom change event
			 * Solution based on dom-testing-library
			 * See https://github.com/facebook/react/issues/10135#issuecomment-401496776
			 * See https://github.com/testing-library/dom-testing-library/blob/main/src/events.js#L104-L123
			 */
			const { set: valueSetter } =
				Object.getOwnPropertyDescriptor(element, 'value') || {};
			const prototype = Object.getPrototypeOf(element);
			const { set: prototypeValueSetter } =
				Object.getOwnPropertyDescriptor(prototype, 'value') || {};

			if (prototypeValueSetter && valueSetter !== prototypeValueSetter) {
				prototypeValueSetter.call(element, inputValue);
			} else if (valueSetter) {
				valueSetter.call(element, inputValue);
			} else {
				throw new Error('The given element does not have a value setter');
			}

			isChanged = true;
		}
	}

	if (defaultValue) {
		element.defaultValue = defaultValue[0] ?? '';
	}

	return isChanged;
}

export function isDirtyInput(
	element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
): boolean {
	if (isInputElement(element)) {
		switch (element.type) {
			case 'checkbox':
			case 'radio':
				return element.checked !== element.defaultChecked;
			case 'file':
				return (element.files?.length ?? 0) > 0;
			default:
				return element.value !== element.defaultValue;
		}
	} else if (isSelectElement(element)) {
		return Array.from(element.options).some(
			(option) => option.selected !== option.defaultSelected,
		);
	} else if (isTextAreaElement(element)) {
		return element.value !== element.defaultValue;
	}

	return false;
}
