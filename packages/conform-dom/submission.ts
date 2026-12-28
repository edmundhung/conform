import { isGlobalInstance } from './dom';
import type { DefaultValue, FieldName, FormValue } from './form';
import {
	isPathPrefix,
	getPathValue,
	getRelativePath,
	setPathValue,
	appendPath,
	formatPath,
	parsePath,
	checkMissingItems,
	checkValuePaths,
	ParseError,
	MAX_NAME_LENGTH,
} from './formdata';
import type { ParseSubmissionOptions as FutureParseSubmissionOptions } from './formdata';
import { invariant, isPlainObject } from './util';

/**
 * The options of `parseSubmission()` from the future export, along with the deprecated
 * `allowMissingItems` option that `parse()` still accepts.
 */
export type ParseSubmissionOptions = FutureParseSubmissionOptions & {
	/**
	 * @deprecated A temporary workaround for existing forms with lists that are missing an item.
	 * Not recommended. If you believe there's a legitimate use case, please start a discussion at
	 * https://github.com/edmundhung/conform/discussions.
	 *
	 * Each key names a list that can skip items, with `[]` in place of each index
	 * (e.g. `tasks[].tags`), and each value is the most items that list can have when
	 * it skips some, counting the missing ones.
	 */
	allowMissingItems?: Readonly<Record<string, number>> | undefined;
};

export type SubmissionState = {
	validated: Record<string, boolean>;
};

export type SubmissionPayload<Entry extends FormDataEntryValue> =
	| Entry
	| SubmissionPayload<Entry>[]
	| { [key: string]: SubmissionPayload<Entry> };

export type SubmissionContext<Value = null, FormError = string[]> = {
	intent: Intent | null;
	payload: Record<string, SubmissionPayload<FormDataEntryValue>>;
	fields: Set<string>;
	value?: Value;
	error?: Record<string, FormError | null> | null;
	state?: SubmissionState;
};

export type Submission<Schema, FormError = string[], FormValue = Schema> =
	| {
			status: 'success';
			payload: Record<string, SubmissionPayload<FormDataEntryValue>>;
			value: FormValue;
			reply(options?: ReplyOptions<FormError>): SubmissionResult<FormError>;
	  }
	| {
			status: 'error' | undefined;
			payload: Record<string, SubmissionPayload<FormDataEntryValue>>;
			error: Record<string, FormError | null> | null;
			reply(options?: ReplyOptions<FormError>): SubmissionResult<FormError>;
	  };

export type SubmissionResult<FormError = string[]> = {
	status?: 'error' | 'success';
	intent?: Intent;
	initialValue?: Record<string, SubmissionPayload<string>> | null;
	fields?: string[];
	error?: Record<string, FormError | null>;
	state?: SubmissionState;
};

export type ReplyOptions<FormError> =
	| {
			resetForm?: boolean;
	  }
	| {
			formErrors?: FormError;
			fieldErrors?: Record<string, FormError>;
			hideFields?: string[];
	  };

/**
 * The name to be used when submitting a form control
 */
export const INTENT = '__intent__';

/**
 * The name to be used when submitting a state
 */
export const STATE = '__state__';

export function getSubmissionContext(
	body: FormData | URLSearchParams,
): SubmissionContext {
	const intent = body.get(INTENT);
	const state = body.get(STATE);

	if (typeof intent !== 'string' && intent !== null) {
		throw new ParseError('INVALID_INTENT', 'Unknown form control intent');
	}

	const context: SubmissionContext = {
		payload: {},
		fields: new Set(),
		intent: getIntent(intent),
	};

	if (typeof state === 'string' && state !== '') {
		try {
			const validated = JSON.parse(state)?.validated;

			// Other values could make the validated state a list, e.g. one that a huge
			// field index then makes very large, or be too deep to send back
			if (
				isPlainObject(validated) &&
				Object.values(validated).every((value) => typeof value === 'boolean')
			) {
				// Anything else in the state is left out, as it's never used
				context.state = { validated: validated as Record<string, boolean> };
			}
		} catch {
			// A malformed state is left out, as it only tracks which fields have been validated
		}
	}

	for (const [name, next] of body.entries()) {
		if (name === INTENT || name === STATE) {
			continue;
		}

		// Ignored like other names that can't be parsed, but also left out of the
		// fields, as the validated state gets slow with many very long names
		if (name.length > MAX_NAME_LENGTH) {
			continue;
		}

		context.fields.add(name);
		setPathValue(
			context.payload,
			name,
			(prev: unknown) => {
				if (prev === undefined) {
					return next;
				} else if (Array.isArray(prev)) {
					prev.push(next);
					return prev;
				} else {
					return [prev, next];
				}
			},
			{
				mutate: true,
				silent: true,
			},
		);
	}

	return context;
}

export function parse<FormValue, FormError>(
	payload: FormData | URLSearchParams,
	options: {
		resolve: (
			payload: Record<string, any>,
			intent: Intent | null,
		) => { value?: FormValue; error?: Record<string, FormError | null> | null };
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Submission<FormValue, FormError>;
export function parse<FormValue, FormError>(
	payload: FormData | URLSearchParams,
	options: {
		resolve: (
			payload: Record<string, any>,
			intent: Intent | null,
		) => Promise<{
			value?: FormValue;
			error?: Record<string, FormError | null> | null;
		}>;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Promise<Submission<FormValue, FormError>>;
export function parse<FormValue, FormError>(
	payload: FormData | URLSearchParams,
	options: {
		resolve: (
			payload: Record<string, any>,
			intent: Intent | null,
		) =>
			| { value?: FormValue; error?: Record<string, FormError | null> | null }
			| Promise<{
					value?: FormValue;
					error?: Record<string, FormError | null> | null;
			  }>;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Submission<FormValue, FormError> | Promise<Submission<FormValue, FormError>>;
export function parse<FormValue, FormError>(
	payload: FormData | URLSearchParams,
	options: {
		resolve: (
			payload: Record<string, any>,
			intent: Intent | null,
		) =>
			| { value?: FormValue; error?: Record<string, FormError | null> | null }
			| Promise<{
					value?: FormValue;
					error?: Record<string, FormError | null> | null;
			  }>;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
):
	| Submission<FormValue, FormError>
	| Promise<Submission<FormValue, FormError>> {
	const context = getSubmissionContext(payload);
	const intent = context.intent;

	checkMissingItems(context.payload, options.allowMissingItems);

	if (intent) {
		try {
			switch (intent.type) {
				case 'update': {
					const name = appendPath(intent.payload.name, intent.payload.index);
					const value = intent.payload.value;

					if (typeof intent.payload.value !== 'undefined') {
						if (name) {
							setPathValue(context.payload, name, () => value, {
								mutate: true,
							});
						} else {
							context.payload = value;
						}
					}
					break;
				}
				case 'reset': {
					const name = appendPath(intent.payload.name, intent.payload.index);

					if (name) {
						setPathValue(context.payload, name, () => undefined, {
							mutate: true,
						});
					} else {
						context.payload = {};
					}
					break;
				}
				case 'insert':
				case 'remove':
				case 'reorder': {
					setListValue(context.payload, intent);
					break;
				}
			}

			checkMissingItems(context.payload, options.allowMissingItems);
		} catch (error) {
			if (error instanceof ParseError) {
				throw error;
			}

			throw new ParseError(
				'INVALID_INTENT',
				error instanceof Error ? error.message : String(error),
			);
		}
	}

	const result = options.resolve(context.payload, intent);
	const mergeResolveResult = (resolved: {
		error?: Record<string, FormError | null> | null;
		value?: FormValue;
	}) =>
		createSubmission({
			...context,
			value: resolved.value,
			error: resolved.error,
		});

	if (result instanceof Promise) {
		return result.then(mergeResolveResult);
	}

	return mergeResolveResult(result);
}

export function createSubmission<FormValue, FormError>(
	context: SubmissionContext<FormValue, FormError>,
): Submission<FormValue, FormError> {
	if (context.intent || context.error !== undefined) {
		return {
			status: !context.intent ? 'error' : undefined,
			payload: context.payload,
			error: typeof context.error !== 'undefined' ? context.error : {},
			reply(options) {
				return replySubmission(context, options);
			},
		};
	}
	return {
		status: 'success',
		payload: context.payload,
		value: context.value as FormValue,
		reply(options) {
			return replySubmission(context, options);
		},
	};
}

export function replySubmission<FormError>(
	context: SubmissionContext<unknown, FormError>,
	options: ReplyOptions<FormError> = {},
): SubmissionResult<FormError> {
	if (
		('resetForm' in options && options.resetForm) ||
		(context.intent?.type === 'reset' &&
			(context.intent.payload.name ?? '') === '')
	) {
		return { initialValue: null };
	}

	if ('hideFields' in options && options.hideFields) {
		for (const name of options.hideFields) {
			const value = getPathValue(context.payload, name);

			if (typeof value !== 'undefined') {
				setPathValue(context.payload, name, () => undefined, {
					mutate: true,
				});
			}
		}
	}

	const extraError =
		'formErrors' in options || 'fieldErrors' in options
			? normalize<Record<string, FormError | null>>({
					'': options.formErrors ?? null,
					...options.fieldErrors,
				})
			: null;
	const error =
		context.error || extraError
			? {
					...context.error,
					...extraError,
				}
			: undefined;

	const initialValue =
		(normalize(
			context.payload,
			// We can't serialize the file and send it back from the server, but we can preserve it in the client
			typeof document !== 'undefined',
			// We need the file on the client because it's treated as the form value
			// But we will exclude the File type for now as it's only used by the internal
			// form state and we will remove the need to preserve the file on the client soon
		) as Record<string, SubmissionPayload<string>>) ?? {};

	return {
		status: context.intent ? undefined : error ? 'error' : 'success',
		intent: context.intent ? context.intent : undefined,
		initialValue,
		error,
		state: context.state,
		fields: Array.from(context.fields),
	};
}

export type ValidateIntent<Schema = any> = {
	type: 'validate';
	payload: {
		name?: FieldName<Schema>;
	};
};

export type ResetIntent<Schema = any> = {
	type: 'reset';
	payload:
		| {
				name?: FieldName<Schema>;
				index?: never;
		  }
		| {
				name: FieldName<Schema>;
				index: Schema extends Array<unknown> ? number : never;
		  };
};

export type UpdateIntent<Schema = any> = {
	type: 'update';
	payload:
		| {
				name?: FieldName<Schema>;
				index?: never;
				value?: NonNullable<DefaultValue<Schema>>;
				validated?: boolean;
		  }
		| {
				name: FieldName<Schema>;
				index: Schema extends Array<unknown> ? number : never;
				value?: Schema extends Array<infer Item>
					? NonNullable<DefaultValue<Item>>
					: never;
				validated?: boolean;
		  };
};

export type RemoveIntent<Schema = any> = {
	type: 'remove';
	payload: {
		name: FieldName<Schema>;
		index: number;
	};
};

export type InsertIntent<Schema = any> = {
	type: 'insert';
	payload: {
		name: FieldName<Schema>;
		defaultValue?: Schema extends Array<infer Item>
			? DefaultValue<Item>
			: never;
		index?: number;
	};
};

export type ReorderIntent<Schema = any> = {
	type: 'reorder';
	payload: {
		name: FieldName<Schema>;
		from: number;
		to: number;
	};
};

export type Intent<Schema = any> =
	| ValidateIntent<Schema>
	| ResetIntent<Schema>
	| UpdateIntent<Schema>
	| ReorderIntent<Schema>
	| RemoveIntent<Schema>
	| InsertIntent<Schema>;

export function getIntent(
	serializedIntent: string | null | undefined,
): Intent | null {
	if (!serializedIntent) {
		return null;
	}

	try {
		const control = JSON.parse(serializedIntent);

		if (
			typeof control.type !== 'string' ||
			!isPlainObject(control.payload) ||
			// The name and indexes are used to build field paths, so any other type
			// could reach properties that a path string can't, like `__proto__`
			(typeof control.payload.name !== 'undefined' &&
				typeof control.payload.name !== 'string') ||
			(typeof control.payload.index !== 'undefined' &&
				typeof control.payload.index !== 'number') ||
			(typeof control.payload.from !== 'undefined' &&
				typeof control.payload.from !== 'number') ||
			(typeof control.payload.to !== 'undefined' &&
				typeof control.payload.to !== 'number')
		) {
			throw new Error('Unknown form control intent');
		}

		checkValuePaths(control.payload);

		// Anything else in the intent is left out, as it's never used
		return { type: control.type, payload: control.payload };
	} catch (error) {
		throw new ParseError(
			'INVALID_INTENT',
			error instanceof Error ? error.message : String(error),
		);
	}
}

export function serializeIntent<Schema>(intent: Intent<Schema>): string {
	switch (intent.type) {
		case 'insert':
			return JSON.stringify({
				type: intent.type,
				payload: {
					...intent.payload,
					defaultValue: serialize(intent.payload.defaultValue),
				},
			});
		case 'update':
			return JSON.stringify({
				type: intent.type,
				payload: {
					...intent.payload,
					value: serialize(intent.payload.value),
				},
			});
		default:
			return JSON.stringify(intent);
	}
}

export function updateList(
	list: unknown,
	intent: InsertIntent | RemoveIntent | ReorderIntent,
): void {
	invariant(
		Array.isArray(list),
		`Failed to update list. The value is not an array.`,
	);

	switch (intent.type) {
		case 'insert':
			list.splice(
				intent.payload.index ?? list.length,
				0,
				intent.payload.defaultValue,
			);
			break;
		case 'remove':
			list.splice(intent.payload.index, 1);
			break;
		case 'reorder':
			list.splice(intent.payload.to, 0, ...list.splice(intent.payload.from, 1));
			break;
		default:
			throw new Error('Unknown list intent received');
	}
}

export function setListValue(
	data: Record<string, unknown>,
	intent: InsertIntent | RemoveIntent | ReorderIntent,
): void {
	setPathValue(
		data,
		intent.payload.name,
		(value: unknown) => {
			const list = value ?? [];

			updateList(list, intent);

			return list;
		},
		{ mutate: true },
	);
}

/**
 * A placeholder symbol for the root value of a nested object
 */
export const root = Symbol.for('root');

/**
 * Removes the state of every field nested under the given name
 */
export function clearState(state: Record<string, unknown>, name: string): void {
	for (const key of Object.keys(state)) {
		if (key !== name && isPathPrefix(key, name)) {
			delete state[key];
		}
	}
}

/**
 * Moves the state of each list item to follow the intent, e.g. removing
 * `tasks[0]` moves the state of `tasks[1].title` to `tasks[0].title`.
 *
 * It renames the keys one by one instead of building the list, because an
 * index in the state can be large enough to make building the list slow.
 */
export function setListState(
	state: Record<string, unknown>,
	intent: InsertIntent | RemoveIntent | ReorderIntent,
	getDefaultValue?: (defaultValue: any) => any,
): void {
	const listName = intent.payload.name;
	const listPath = parsePath(listName);
	const items: Array<{
		index: number;
		path: Array<string | number>;
		value: unknown;
	}> = [];
	// The list is as long as the last item that has any state
	let length = 0;

	// Take out the state of every item in the list
	for (const key of Object.keys(state)) {
		if (key === listName || !isPathPrefix(key, listName)) {
			continue;
		}

		const [index, ...path] = getRelativePath(key, listPath) ?? [];

		if (typeof index === 'number') {
			items.push({ index, path, value: state[key] });
			length = Math.max(length, index + 1);
			delete state[key];
		}
	}

	// Put it back under each item's new index
	for (const item of items) {
		const index = getNewIndex(item.index, intent, length);

		if (typeof index !== 'undefined') {
			state[formatPath([...listPath, index, ...item.path])] = item.value;
		}
	}

	// Add the state of the inserted item
	if (intent.type === 'insert') {
		const index = getSpliceIndex(intent.payload.index ?? length, length);

		Object.assign(
			state,
			flatten(getDefaultValue?.(intent.payload.defaultValue), {
				resolve(data) {
					if (isPlainObject(data) || Array.isArray(data)) {
						// @ts-expect-error
						return data[root] ?? null;
					}

					return data;
				},
				prefix: formatPath([...listPath, index]),
			}),
		);
	}
}

/**
 * Returns the index a list item moves to after the intent, or `undefined` if the
 * item is removed. This matches how `updateList` changes the list with `splice`.
 */
function getNewIndex(
	index: number,
	intent: InsertIntent | RemoveIntent | ReorderIntent,
	length: number,
): number | undefined {
	switch (intent.type) {
		case 'insert': {
			const insertAt = getSpliceIndex(intent.payload.index ?? length, length);

			return index < insertAt ? index : index + 1;
		}
		case 'remove': {
			const removeAt = getSpliceIndex(intent.payload.index, length);

			if (index === removeAt) {
				return undefined;
			}

			return index < removeAt ? index : index - 1;
		}
		case 'reorder': {
			const from = getSpliceIndex(intent.payload.from, length);

			// Nothing moves if `from` is past the end of the list
			if (from === length) {
				return index;
			}

			const to = getSpliceIndex(intent.payload.to, length - 1);

			if (index === from) {
				return to;
			}

			// Close the gap the moved item leaves, then make room where it goes
			const indexAfterRemoval = index < from ? index : index - 1;

			return indexAfterRemoval < to ? indexAfterRemoval : indexAfterRemoval + 1;
		}
	}
}

/**
 * Returns where `splice` starts for the given index, e.g. `-1` is the last item
 */
function getSpliceIndex(index: number, length: number): number {
	const start = Math.trunc(index) || 0;

	return start < 0 ? Math.max(length + start, 0) : Math.min(start, length);
}

export function serialize<Schema>(defaultValue: Schema): FormValue<Schema> {
	if (isPlainObject(defaultValue)) {
		// @ts-expect-error FIXME
		return Object.entries(defaultValue).reduce<Record<string, unknown>>(
			(result, [key, value]) => {
				result[key] = serialize(value);
				return result;
			},
			{},
		);
	} else if (Array.isArray(defaultValue)) {
		// @ts-expect-error FIXME
		return defaultValue.map(serialize);
	} else if (defaultValue instanceof Date) {
		// @ts-expect-error FIXME
		return defaultValue.toISOString();
	} else if (typeof defaultValue === 'boolean') {
		// @ts-expect-error FIXME
		return defaultValue ? 'on' : undefined;
	} else if (
		typeof defaultValue === 'number' ||
		typeof defaultValue === 'bigint'
	) {
		// @ts-expect-error FIXME
		return defaultValue.toString();
	} else {
		// @ts-expect-error FIXME
		return defaultValue ?? undefined;
	}
}

/**
 * Normalize value by removing empty object or array, empty string and null values
 */
export function normalize<Type extends Record<string, unknown>>(
	value: Type,
	acceptFile?: boolean,
): Type | undefined;
export function normalize<Type extends Array<unknown>>(
	value: Type,
	acceptFile?: boolean,
): Type | undefined;
export function normalize(
	value: unknown,
	acceptFile?: boolean,
): unknown | undefined;
export function normalize<
	Type extends Record<string, unknown> | Array<unknown>,
>(
	value: Type,
	acceptFile = true,
): Record<string, unknown> | Array<unknown> | undefined {
	if (isPlainObject(value)) {
		const obj = Object.keys(value)
			.sort()
			.reduce<Record<string, unknown>>((result, key) => {
				const data = normalize(value[key], acceptFile);

				if (typeof data !== 'undefined') {
					result[key] = data;
				}

				return result;
			}, {});

		if (Object.keys(obj).length === 0) {
			return;
		}

		return obj;
	}

	if (Array.isArray(value)) {
		if (value.length === 0) {
			return undefined;
		}

		return value.map((item) => normalize(item, acceptFile));
	}

	if (
		(typeof value === 'string' && value === '') ||
		value === null ||
		(isGlobalInstance(value, 'File') && (!acceptFile || value.size === 0))
	) {
		return;
	}

	return value;
}

/**
 * Flatten a tree into a dictionary
 */
export function flatten(
	data: unknown,
	options: {
		resolve?: (data: unknown) => unknown;
		prefix?: string;
	} = {},
): Record<string, unknown> {
	const result: Record<string, unknown> = {};
	const resolve = options.resolve ?? ((data) => data);

	function process(data: unknown, prefix: string) {
		const value = normalize(resolve(data));

		if (typeof value !== 'undefined') {
			result[prefix] = value;
		}

		if (Array.isArray(data)) {
			for (let i = 0; i < data.length; i++) {
				process(data[i], `${prefix}[${i}]`);
			}
		} else if (isPlainObject(data)) {
			for (const [key, value] of Object.entries(data)) {
				process(value, prefix ? `${prefix}.${key}` : key);
			}
		}
	}

	if (data) {
		process(data, options.prefix ?? '');
	}

	return result;
}
