import {
	change,
	focus,
	getPathValue,
	isFieldElement,
	isGlobalInstance,
	requestIntent,
	Serialize,
	setPathValue,
	updateField,
} from '@conform-to/dom/future';
import type {
	ControlOptions,
	ErrorContext,
	FormRef,
	IntentDispatcher,
	IntentHandler,
} from './types';
import { serializeIntent } from './intent';
import { hasFieldError } from './state';

export function getFormElement(
	formRef: FormRef | undefined,
): HTMLFormElement | null {
	if (typeof formRef === 'undefined') {
		return null;
	}

	if (typeof formRef !== 'string') {
		const element = formRef.current;

		if (!element) {
			return null;
		}

		return isGlobalInstance(element, 'HTMLFormElement')
			? element
			: element.form;
	}

	return document.forms.namedItem(formRef);
}

export function getSubmitEvent(
	event: React.FormEvent<HTMLFormElement>,
): SubmitEvent {
	if (event.type !== 'submit') {
		throw new Error('The event is not a submit event');
	}

	return event.nativeEvent as SubmitEvent;
}

export function initializeField(
	element: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
	options:
		| {
				defaultValue?: unknown;
				defaultChecked?: boolean | undefined;
				value?: string | undefined;
		  }
		| undefined,
): void {
	if (element.dataset.conform) {
		return;
	}

	const defaultValue =
		typeof options?.value === 'string' ||
		typeof options?.defaultChecked === 'boolean'
			? options.defaultChecked
				? (options.value ?? 'on')
				: null
			: options?.defaultValue;

	// Use change helper to set value and dispatch events
	// This syncs React's internal value tracker so subsequent
	// programmatic changes will properly trigger onChange
	if (defaultValue !== undefined) {
		change(element, defaultValue, {
			// To avoid triggering validation on initialization
			preventDefault: true,
		});
	}

	// Set the default value after change to preserve it for form reset
	updateField(element, { defaultValue });

	element.dataset.conform = 'initialized';
}

export function resolveControlPayload(
	input:
		| HTMLInputElement
		| HTMLSelectElement
		| HTMLTextAreaElement
		| HTMLFieldSetElement
		| Array<HTMLInputElement>,
): unknown {
	if (Array.isArray(input)) {
		let options: string[] | undefined;

		for (const element of input) {
			if (element.type === 'radio' && element.checked) {
				return element.value;
			}

			if (element.type === 'checkbox') {
				options ??= [];
				if (element.checked) {
					options.push(element.value);
				}
			}
		}

		return options;
	}

	if (input instanceof HTMLInputElement) {
		switch (input.type) {
			case 'file': {
				return input.files ? Array.from(input.files) : [];
			}
			case 'radio':
			case 'checkbox':
				return input.checked ? input.value : null;
		}
	} else if (input instanceof HTMLSelectElement && input.multiple) {
		return Array.from(input.selectedOptions).map((option) => option.value);
	} else if (input instanceof HTMLFieldSetElement) {
		if (input.elements.length === 0) {
			return null;
		}

		const result = {};
		const entries: Map<string, unknown> = new Map();

		for (const element of input.elements) {
			if (isFieldElement(element)) {
				const payload = resolveControlPayload(element);
				const value = entries.get(element.name);

				if (element.type === 'checkbox') {
					entries.set(
						element.name,
						value === undefined
							? payload
							: (Array.isArray(value)
									? [...value, payload]
									: [value, payload]
								).filter((v) => v !== null),
					);
				} else if (element.type === 'radio') {
					entries.set(
						element.name,
						value == null ? payload : payload === null ? value : payload,
					);
				} else {
					entries.set(
						element.name,
						value === undefined
							? payload
							: Array.isArray(value)
								? [...value, payload]
								: [value, payload],
					);
				}
			}
		}

		for (const [name, value] of entries) {
			setPathValue(result, name, value, { mutate: true });
		}

		return getPathValue(result, input.name);
	}

	return input.value;
}

export function deriveDefaultPayload(options: ControlOptions): unknown {
	if (
		'defaultChecked' in options &&
		typeof options.defaultChecked === 'boolean'
	) {
		return options.defaultChecked ? (options.value ?? 'on') : null;
	}

	if ('defaultValue' in options) {
		return options.defaultValue;
	}
}

/**
 * Focuses the first field with validation errors on default form submission.
 * Does nothing if the submission was triggered with a specific intent (e.g. validate / insert)
 */
export function focusFirstInvalidField<ErrorShape>(
	ctx: ErrorContext<ErrorShape>,
) {
	if (ctx.intent && ctx.intent.type !== 'submit') {
		return;
	}

	for (const element of ctx.formElement.elements) {
		if (
			!(isFieldElement(element) || element instanceof HTMLFieldSetElement) ||
			element.name === '' ||
			!hasFieldError(ctx.error, element.name)
		) {
			continue;
		}

		// Treat fieldset as a focusable field only if it is hidden
		if (element.type === 'fieldset' && !element.hidden) {
			continue;
		}

		if (
			element.hidden ||
			element.type === 'hidden' ||
			element.type === 'fieldset'
		) {
			focus(element);
		} else {
			element.focus();
		}
		break;
	}
}

export function updateFormValue(
	form: HTMLFormElement,
	targetValue: Record<string, unknown>,
	serialize: Serialize,
): void {
	for (const element of form.elements) {
		if (isFieldElement(element) && element.name && element.type !== 'hidden') {
			const fieldValue = getPathValue(targetValue, element.name);

			if (element.type === 'file' && fieldValue === undefined) {
				// Do not update file inputs unless there's a target value
				continue;
			}

			const value = serialize(fieldValue, { name: element.name });

			// Treat undefined as null to clear the field value
			change(element, value !== undefined ? value : null, {
				preventDefault: true,
			});
		}
	}
}

export function resetFormValue(
	form: HTMLFormElement,
	defaultValue: Record<string, unknown>,
	serialize: Serialize,
): void {
	for (const element of form.elements) {
		if (
			isFieldElement(element) &&
			element.name &&
			element.type !== 'hidden' &&
			element.type !== 'file'
		) {
			const fieldValue = getPathValue(defaultValue, element.name);
			const value = serialize(fieldValue, { name: element.name });

			updateField(element, {
				defaultValue: value !== undefined ? value : null,
			});
		}
	}

	form.reset();
}

/**
 * Creates a proxy that dynamically generates intent dispatch functions.
 * Each property access returns a function that submits the intent to the form.
 */
export function createIntentDispatcher<
	FormShape extends Record<string, any>,
	IntentHandlers extends Record<string, IntentHandler<any, any>>,
>(
	formElement: HTMLFormElement | (() => HTMLFormElement | null),
	intentName: string,
): IntentDispatcher<FormShape, IntentHandlers> {
	return new Proxy({} as IntentDispatcher<FormShape, IntentHandlers>, {
		get(target, type, receiver) {
			if (typeof type === 'string') {
				const serialize = (...args: unknown[]) =>
					serializeIntent({
						type,
						args,
					});

				// @ts-expect-error
				target[type] ??= Object.assign(
					(...args: unknown[]) => {
						const form =
							typeof formElement === 'function' ? formElement() : formElement;

						if (!form) {
							throw new Error(
								`Dispatching "${type}" intent failed; No form element found.`,
							);
						}

						requestIntent(form, intentName, serialize(...args));
					},
					{ serialize },
				);
			}

			return Reflect.get(target, type, receiver);
		},
	});
}

type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const PERSIST_ATTR = 'data-conform-persist';
const containerCache = new WeakMap<HTMLFormElement, HTMLDivElement>();

/**
 * Persisted inputs of each form by boundary name, so a boundary can find its
 * own persisted inputs without searching those of every other boundary.
 */
const persistedInputsCache = new WeakMap<
	HTMLFormElement,
	Map<string, FieldElement[]>
>();

/**
 * Gets or creates a hidden container for persisted inputs.
 * Using a container div instead of appending directly to <form> provides ~10x
 * better performance (form.elements bookkeeping is expensive at scale).
 */
function getPersistContainer(form: HTMLFormElement): HTMLDivElement {
	let container = containerCache.get(form);

	// Verify container is still attached to the form
	if (container && container.parentNode !== form) {
		container = undefined;
	}

	if (!container) {
		container = form.ownerDocument.createElement('div');
		container.setAttribute(PERSIST_ATTR, '');
		container.hidden = true;
		form.appendChild(container);
		containerCache.set(form, container);
	}

	return container;
}

function getPersistedInputsByBoundary(
	form: HTMLFormElement,
): Map<string, FieldElement[]> {
	let persistedInputs = persistedInputsCache.get(form);

	if (!persistedInputs) {
		persistedInputs = new Map();
		persistedInputsCache.set(form, persistedInputs);
	}

	return persistedInputs;
}

/**
 * Restores values from preserved inputs and removes them.
 * Called when PreserveBoundary mounts.
 */
export function cleanupPreservedInputs(
	boundary: HTMLElement,
	form: HTMLFormElement,
	name: string,
): void {
	const inputs = boundary.querySelectorAll<FieldElement>(
		'input,select,textarea',
	);
	const container = getPersistContainer(form);
	const persistedInputsByBoundary = getPersistedInputsByBoundary(form);
	// Skip persisted inputs that are no longer in the container,
	// e.g. if the container was removed and created again
	const persistedInputs = (persistedInputsByBoundary.get(name) ?? []).filter(
		(persisted) => persisted.parentNode === container,
	);
	const persistedInputsByName = new Map<string, FieldElement[]>();

	persistedInputsByBoundary.delete(name);

	for (const persisted of persistedInputs) {
		const list = persistedInputsByName.get(persisted.name);

		if (list) {
			list.push(persisted);
		} else {
			persistedInputsByName.set(persisted.name, [persisted]);
		}
	}

	for (const input of inputs) {
		if (!isFieldElement(input) || !input.name) {
			continue;
		}

		// For checkbox/radio, match by field name + value
		// For other inputs, match by field name only
		// Compare the value property, as a checkbox or radio without a value
		// attribute still has the value "on"
		const isCheckboxOrRadio =
			input.type === 'checkbox' || input.type === 'radio';
		const candidates = persistedInputsByName.get(input.name) ?? [];
		const index = isCheckboxOrRadio
			? candidates.findIndex((persisted) => persisted.value === input.value)
			: 0;
		const persisted = candidates[index];

		if (persisted) {
			if (
				input instanceof HTMLInputElement &&
				persisted instanceof HTMLInputElement
			) {
				if (isCheckboxOrRadio) {
					input.checked = persisted.checked;
				} else if (input.type === 'file') {
					// Restore files from the persisted input (may be empty)
					input.files = persisted.files;
				} else {
					input.value = persisted.value;
				}
			} else if (
				input instanceof HTMLSelectElement &&
				persisted instanceof HTMLSelectElement
			) {
				const selectedByValue = new Map<string, boolean>();

				for (const option of persisted.options) {
					if (!selectedByValue.has(option.value)) {
						selectedByValue.set(option.value, option.selected);
					}
				}

				for (const option of input.options) {
					option.selected = selectedByValue.get(option.value) ?? false;
				}
			} else if (
				input instanceof HTMLTextAreaElement &&
				persisted instanceof HTMLTextAreaElement
			) {
				input.value = persisted.value;
			}

			// Each persisted input restores one input only
			candidates.splice(index, 1);
		}
	}

	// Remove all persisted inputs of this boundary, including those whose
	// input was removed from the boundary
	for (const persisted of persistedInputs) {
		persisted.remove();
	}
}

/**
 * Clones inputs as hidden elements to preserve their values.
 * Called when PreserveBoundary unmounts.
 */
export function preserveInputs(
	inputs: Iterable<FieldElement>,
	form: HTMLFormElement,
	name: string,
): void {
	// Get the persist container once, outside the loop
	const container = getPersistContainer(form);
	const persistedInputsByBoundary = getPersistedInputsByBoundary(form);
	let persistedInputs = persistedInputsByBoundary.get(name);

	if (!persistedInputs) {
		persistedInputs = [];
		persistedInputsByBoundary.set(name, persistedInputs);
	}

	for (const input of inputs) {
		if (!isFieldElement(input) || !input.name) {
			continue;
		}

		// Skip unchecked checkbox/radio (they don't contribute to FormData)
		if (
			input instanceof HTMLInputElement &&
			(input.type === 'checkbox' || input.type === 'radio') &&
			!input.checked
		) {
			continue;
		}

		// Clone the input element and hide it
		const clone = input.cloneNode(true) as typeof input;
		clone.hidden = true;

		// Copy dynamic state that cloneNode doesn't preserve
		if (input instanceof HTMLSelectElement) {
			// cloneNode doesn't copy selected state for options
			for (let i = 0; i < input.options.length; i++) {
				const inputOption = input.options[i];
				const cloneOption = (clone as HTMLSelectElement).options[i];
				if (inputOption && cloneOption) {
					cloneOption.selected = inputOption.selected;
				}
			}
		} else if (input instanceof HTMLInputElement && input.type === 'file') {
			// cloneNode doesn't copy files
			(clone as HTMLInputElement).files = input.files;
		}

		// Append to persist container (faster than appending directly to form)
		container.appendChild(clone);
		persistedInputs.push(clone);
	}
}
