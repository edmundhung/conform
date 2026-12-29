// Small helpers the React package keeps to itself instead of importing
// `@conform-to/dom/future` internals.

/** Whether an event target is a named field or fieldset, as the form handlers expect */
export function isNamedField(
	target: EventTarget | null,
): target is
	| HTMLInputElement
	| HTMLSelectElement
	| HTMLTextAreaElement
	| HTMLFieldSetElement {
	if (
		target instanceof HTMLInputElement &&
		(target.type === 'submit' ||
			target.type === 'button' ||
			target.type === 'reset')
	) {
		return false;
	}

	return (
		(target instanceof HTMLInputElement ||
			target instanceof HTMLSelectElement ||
			target instanceof HTMLTextAreaElement ||
			target instanceof HTMLFieldSetElement) &&
		target.name !== ''
	);
}

/** The default `isSchema` check of `configureForms` */
export function isStandardSchemaV1(schema: unknown): boolean {
	return (
		typeof schema === 'object' &&
		schema !== null &&
		'~standard' in schema &&
		typeof schema['~standard'] === 'object' &&
		schema['~standard'] !== null &&
		'version' in schema['~standard'] &&
		schema['~standard'].version === 1
	);
}

function isPlainObject(
	obj: unknown,
): obj is Record<string | number | symbol, unknown> {
	return (
		!!obj &&
		obj.constructor === Object &&
		Object.getPrototypeOf(obj) === Object.prototype
	);
}

export function deepEqual(left: unknown, right: unknown): boolean {
	if (Object.is(left, right)) {
		return true;
	}

	if (left == null || right == null) {
		return false;
	}

	// Compare plain objects
	if (isPlainObject(left) && isPlainObject(right)) {
		const prevKeys = Object.keys(left);
		const nextKeys = Object.keys(right);

		if (prevKeys.length !== nextKeys.length) {
			return false;
		}

		for (const key of prevKeys) {
			if (
				!Object.prototype.hasOwnProperty.call(right, key) ||
				!deepEqual(left[key], right[key])
			) {
				return false;
			}
		}

		return true;
	}

	// Compare arrays
	if (Array.isArray(left) && Array.isArray(right)) {
		if (left.length !== right.length) {
			return false;
		}

		for (let i = 0; i < left.length; i++) {
			if (!deepEqual(left[i], right[i])) {
				return false;
			}
		}

		return true;
	}

	return false;
}
