import type {
	CustomSerialize,
	FormError,
	FormValue,
	Serialize,
	Submission,
} from '@conform-to/dom/future';
import {
	formatIssues,
	formatPath,
	parsePath,
	getPathValue,
	isPlainObject,
	isGlobalInstance,
	parseSubmission,
	setPathValue,
	normalizeFormError,
} from '@conform-to/dom/future';
import type { StandardSchemaV1 } from './standard-schema';
import {
	ValidateHandler,
	ValidateResult,
	BaseFieldMetadata,
	ConditionalFieldMetadata,
} from './types';

export function isUndefined(value: unknown): value is undefined {
	return value === undefined;
}

export function isString(value: unknown): value is string {
	return typeof value === 'string';
}

export function isNumber(value: unknown): value is number {
	return typeof value === 'number';
}

export function isNullable<T>(
	value: unknown,
	typeGuard: (value: unknown) => value is T,
): value is T | null {
	return value === null || typeGuard(value);
}

export function isOptional<T>(
	value: unknown,
	typeGuard: (value: unknown) => value is T,
): value is T | undefined {
	return isUndefined(value) || typeGuard(value);
}

function isFileValue(value: unknown): boolean {
	return (
		isGlobalInstance(value, 'File') ||
		(Array.isArray(value) &&
			value.length > 0 &&
			Array.from(value).every((item) => isGlobalInstance(item, 'File')))
	);
}

/** Compares payloads without depending on file values omitted by report(). */
export function isPayloadEqual(left: unknown, right: unknown): boolean {
	// FormData represents a single selected option as a string.
	if (Array.isArray(left) && left.length === 1 && typeof left[0] === 'string') {
		left = left[0];
	}
	if (
		Array.isArray(right) &&
		right.length === 1 &&
		typeof right[0] === 'string'
	) {
		right = right[0];
	}

	if (Object.is(left, right) || isFileValue(left) || isFileValue(right)) {
		return true;
	}

	if (isPlainObject(left) && isPlainObject(right)) {
		for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
			if (isFileValue(left[key]) || isFileValue(right[key])) {
				continue;
			}

			if (
				Object.prototype.hasOwnProperty.call(left, key) !==
					Object.prototype.hasOwnProperty.call(right, key) ||
				!isPayloadEqual(left[key], right[key])
			) {
				return false;
			}
		}

		return true;
	}

	if (Array.isArray(left) && Array.isArray(right)) {
		return (
			left.length === right.length &&
			Array.from(left).every((value, index) =>
				// JSON represents omitted array entries as null.
				isPayloadEqual(value ?? null, right[index] ?? null),
			)
		);
	}

	return false;
}

/** Compares a returned submission with current values, ignoring redacted fields. */
export function isSubmissionPayloadEqual(
	submission: Submission,
	payload: Record<string, unknown>,
): boolean {
	let submittedPayload: Record<string, unknown> = submission.payload;
	for (const name of submission.fields) {
		const path = parsePath(name);
		if (path[path.length - 1] === '') {
			path.pop();
		}
		if (getPathValue(submission.payload, path) == null) {
			// fields retains submitted names even when report() hides their values.
			submittedPayload = setPathValue(submittedPayload, path, undefined);
			payload = setPathValue(payload, path, undefined);
		}
	}
	return isPayloadEqual(submittedPayload, payload);
}

export function getPathArray<Type>(
	formValue: Record<string, Type> | null,
	name: string,
): Array<Type> {
	const value = getPathValue(formValue, name) ?? [];

	if (!Array.isArray(value)) {
		throw new Error(`The value of "${name}" is not an array`);
	}

	return value;
}

export function resolveDefaultValue<Value>(
	defaultValue: Record<string, Value> | URLSearchParams | null | undefined,
	intentName: string,
): Record<string, Value | FormValue> {
	return isGlobalInstance(defaultValue, 'URLSearchParams')
		? parseSubmission(defaultValue, { intentName }).payload
		: (defaultValue ?? {});
}

/**
 * Immutably updates a value at the specified path.
 * Empty path replaces the entire object.
 */
export function updatePathValue<Data>(
	data: Record<string, Data>,
	name: string,
	value: Data | Record<string, Data>,
): Record<string, Data> {
	if (name === '') {
		if (!isPlainObject(value)) {
			throw new Error('The value must be an object');
		}

		return value;
	}

	return setPathValue(data, parsePath(name), value);
}

/**
 * Updates array indices in a field path.
 * Returns null to remove fields, or the updated path with a new index.
 */
export function updatePathIndex(
	name: string,
	listName: string,
	update: (index: number) => number | null,
): string | null {
	const listPaths = parsePath(listName);
	const paths = parsePath(name);

	if (
		paths.length > listPaths.length &&
		listPaths.every((path, index) => paths[index] === path)
	) {
		const currentIndex = paths[listPaths.length];

		if (typeof currentIndex === 'number') {
			const newIndex = update(currentIndex);

			if (newIndex === null) {
				// To remove the item instead of updating it
				return null;
			}

			if (newIndex !== currentIndex) {
				// Replace the index
				paths.splice(listPaths.length, 1, newIndex);

				return formatPath(paths);
			}
		}
	}

	return name;
}

export function resolveSerialize(
	customSerialize: CustomSerialize | undefined,
	defaultSerialize: Serialize,
): Serialize {
	if (typeof customSerialize === 'undefined') {
		return defaultSerialize;
	}

	return function serializeValue(value, context) {
		return customSerialize(value, {
			name: context.name,
			defaultSerialize: (value) => defaultSerialize(value, context),
		});
	};
}

export function normalizeValidateResult<ErrorShape, Value>(
	result: ValidateResult<ErrorShape, Value>,
): {
	error: FormError<ErrorShape> | null;
	value?: Value;
} {
	if (result !== null && 'error' in result) {
		return {
			error: normalizeFormError(result.error),
			value: result.value,
		};
	}

	return {
		error: normalizeFormError(result),
	};
}

/**
 * Handles different validation result formats:
 * - Promise: async validation only
 * - Staged result: immediate result with a pending result
 * - Object: sync validation only
 */
export function resolveValidateResult<ErrorShape, Value>(
	result: ReturnType<ValidateHandler<ErrorShape, Value>>,
) {
	let syncResult: ValidateResult<ErrorShape, Value> | undefined;
	let asyncResult: Promise<ValidateResult<ErrorShape, Value>> | undefined;

	if (result instanceof Promise) {
		asyncResult = result;
	} else if (result && 'result' in result && 'pending' in result) {
		syncResult = result.result;
		asyncResult = result.pending;
	} else {
		syncResult = result;
	}

	return {
		syncResult:
			typeof syncResult === 'undefined'
				? undefined
				: normalizeValidateResult(syncResult),
		asyncResult: asyncResult
			? asyncResult.then(normalizeValidateResult)
			: undefined,
	};
}

/**
 * Resolves a StandardSchema validation result to conform's format.
 */
export function resolveStandardSchemaResult<Value>(
	result: StandardSchemaV1.Result<Value>,
): {
	error: FormError<string[]> | null;
	value?: Value;
} {
	if (!result.issues) {
		return {
			error: null,
			value: result.value,
		};
	}

	return {
		error: formatIssues(result.issues),
	};
}

/**
 * Create a copy of the object with the updated properties if there is any change
 */
export function merge<Obj extends Record<string, any>>(
	obj: Obj,
	update: Partial<Obj>,
): Obj {
	if (
		obj === update ||
		Object.entries(update).every(([key, value]) => obj[key] === value)
	) {
		return obj;
	}

	return Object.assign({}, obj, update);
}

/**
 * Transforms object keys using a mapping function.
 * Keys mapped to null are filtered out.
 */
export function transformKeys<Value>(
	obj: Record<string, Value>,
	fn: (key: string) => string | null,
) {
	const result: Record<string, Value> = {};

	for (const [key, value] of Object.entries(obj)) {
		const name = fn(key);

		if (name !== null) {
			result[name] = value;
		}
	}

	return result;
}

/**
 * Appends item to array only if not already present.
 * Returns original array if item exists, new array if added.
 */
export function appendUniqueItem<Item>(list: Array<Item>, item: Item) {
	if (list.includes(item)) {
		return list;
	}

	return list.concat(item);
}

export function generateUniqueKey() {
	return Math.trunc(Date.now() * Math.random()).toString(36);
}

/**
 * Creates a type-only marker for TypeScript inference.
 *
 * This function always returns `true` at runtime. It exists
 * purely to capture the generic type parameter for compile-time type checking.
 * No runtime validation is performed.
 *
 * Common uses:
 * - `isError`: Specify the error shape for type inference
 * - `when`: Narrow field metadata to specific shapes for conditional props
 *
 * **Example: Specify error shape**
 * ```ts
 * configureForms({
 *   isError: shape<string[]>(),  // errors are string arrays
 * });
 * ```
 *
 * **Example: Conditional field metadata**
 * ```ts
 * extendFieldMetadata(metadata, { when }) {
 *   return {
 *     get dateRangePickerProps() {
 *       return when(metadata, shape<{ start: string; end: string }>(), (m) => ({
 *         startName: m.getFieldset().start.name,
 *         endName: m.getFieldset().end.name,
 *       }));
 *     },
 *   };
 * }
 * ```
 */
export function shape<T>(): (value: unknown) => value is T {
	return (_value): _value is T => true;
}

/**
 * Creates a conditional field metadata property that is only available
 * when the field shape matches the specified type.
 */
export function when<FieldShape, ErrorShape, Metadata>(
	metadata: BaseFieldMetadata<unknown, ErrorShape>,
	_shape: (value: unknown) => value is FieldShape,
	fn: (m: BaseFieldMetadata<FieldShape, ErrorShape>) => Metadata,
): ConditionalFieldMetadata<Metadata, FieldShape> {
	return fn(
		metadata as BaseFieldMetadata<FieldShape, ErrorShape>,
	) as ConditionalFieldMetadata<Metadata, FieldShape>;
}

export function isStandardSchemaV1(
	schema: unknown,
): schema is StandardSchemaV1 {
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

export function validateStandardSchemaV1<Schema extends StandardSchemaV1>(
	schema: Schema,
	payload: Record<string, unknown>,
) {
	const result = schema['~standard'].validate(payload);

	if (result instanceof Promise) {
		return result.then((actualResult) =>
			resolveStandardSchemaResult(actualResult),
		) as any;
	}

	return resolveStandardSchemaResult(result) as any;
}
