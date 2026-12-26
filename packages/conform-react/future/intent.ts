import type {
	ParseSubmissionOptions,
	FormValue,
	Submission,
	SubmissionResult,
} from '@conform-to/dom/future';
import {
	parsePath,
	getPathValue,
	isPlainObject,
	appendPath,
	getRelativePath,
	checkMissingItems,
	isPathPrefix,
	isParseError,
	ParseError,
} from '@conform-to/dom/future';
import {
	getPathArray,
	isUndefined,
	isOptional,
	isNumber,
	isString,
	updatePathValue,
	transformKeys,
	isNullable,
	updatePathIndex,
} from './util';
import type {
	FormIntent,
	IntentHandler,
	NormalizeIntentType,
	UnknownIntent,
	TransportIntent,
	ResetIntent,
	SubmitIntent,
	ValidateIntent,
	UpdateIntent,
	InsertIntent,
	RemoveIntent,
	ReorderIntent,
	DefaultIntentHandlers,
} from './types';

export function defineIntent<Definition = () => void, Payload = never>(
	definition?: Partial<IntentHandler<NormalizeIntentType<Definition>, Payload>>,
): IntentHandler<NormalizeIntentType<Definition>, Payload> {
	return {
		...definition,
		parse:
			definition?.parse ??
			((...args) => {
				if (args.length > 1) {
					throw new Error('Invalid intent arguments');
				}

				return args[0];
			}),
	};
}

export function mergeIntentHandlers<
	DefaultHandlers extends Record<string, IntentHandler<any, any>>,
	CustomHandlers extends Record<string, IntentHandler<any, any>> | undefined,
>(
	defaultHandlers: DefaultHandlers,
	customHandlers: CustomHandlers,
): DefaultHandlers & CustomHandlers {
	return {
		...defaultHandlers,
		...customHandlers,
	};
}

const undefinedArg = '$$__undefined__$$';

/**
 * Serializes a transport intent to string format.
 */
export function serializeIntent(intent: TransportIntent): string {
	const args = intent.args.slice();

	while (args.length > 0 && args[args.length - 1] === undefined) {
		args.pop();
	}

	if (args.length === 0) {
		return `${intent.type}()`;
	}

	const serializedArgs = JSON.stringify(args, function (this, _, value) {
		if (value === undefined && Array.isArray(this)) {
			return undefinedArg;
		}

		return value;
	});

	return `${intent.type}(${serializedArgs.slice(1, -1)})`;
}

/**
 * Parses the serialized intent string into a transport intent.
 * Throws if the serialized arguments are malformed.
 */
export function deserializeIntent(
	serializedIntent: string,
): TransportIntent | undefined {
	const openParenIndex = serializedIntent.indexOf('(');

	if (
		openParenIndex <= 0 ||
		serializedIntent[serializedIntent.length - 1] !== ')'
	) {
		return undefined;
	}

	const type = serializedIntent.slice(0, openParenIndex);
	let args: Array<unknown> = [];
	const serializedArgs = serializedIntent.slice(openParenIndex + 1, -1);

	if (serializedArgs !== '') {
		args = JSON.parse(
			`[${serializedArgs}]`,
			function (this: unknown, _, value: unknown) {
				if (Array.isArray(value)) {
					// Assign `undefined` items here, as returning `undefined` for an item would leave a gap
					for (let index = 0; index < value.length; index++) {
						if (value[index] === undefinedArg) {
							value[index] = undefined;
						}
					}

					return value;
				}

				return value === undefinedArg && !Array.isArray(this)
					? undefined
					: value;
			},
		);

		// Reject arguments with paths deeper or longer than a field name can be,
		// i.e. the 32 segments and 1024 characters that `parsePath` in
		// `@conform-to/dom` allows
		const stack: Array<[value: unknown, depth: number, length: number]> = [
			[args, 0, 0],
		];

		for (let item = stack.pop(); item; item = stack.pop()) {
			const [value, depth, length] = item;

			// Checks any object, as `isPlainObject` is false for one with its own `constructor` key
			if (typeof value === 'object' && value !== null) {
				if (depth === 32) {
					throw new Error('Invalid value: exceeds the maximum depth of 32');
				}

				for (const [key, child] of Object.entries(value)) {
					// JSON keeps `__proto__` as a key, but copying it to another object would
					// change that object's prototype instead
					if (key === '__proto__') {
						throw new Error('Invalid value: "__proto__" is not a valid key');
					}

					// Counted like `formatPath` writes it, e.g. `[0]` or `.title`
					const childLength = Array.isArray(value)
						? length + key.length + 2
						: length + key.length + (length > 0 ? 1 : 0);

					if (childLength > 1024) {
						throw new Error(
							'Invalid value: exceeds the maximum length of 1024',
						);
					}

					stack.push([child, depth + 1, childLength]);
				}
			}
		}
	}

	return {
		type,
		args,
	};
}

export function parseIntent<
	Handlers extends Record<string, IntentHandler<any, any>>,
>(
	intentValue: string | null,
	options: {
		handlers: Handlers;
	},
):
	| FormIntent<Record<string, any>, Handlers>
	| { type: 'submit'; payload: string | undefined }
	| undefined {
	if (intentValue === null) {
		return { type: 'submit', payload: undefined };
	}

	let transportIntent: TransportIntent | undefined;

	try {
		transportIntent = deserializeIntent(intentValue);
	} catch {
		return undefined;
	}

	if (!transportIntent) {
		return { type: 'submit', payload: intentValue };
	}

	const handler = options.handlers[transportIntent.type];

	if (!handler) {
		return undefined;
	}

	try {
		const payload = handler.parse(...transportIntent.args);

		return {
			type: transportIntent.type,
			payload,
		} as any;
	} catch {
		return undefined;
	}
}

export function resolveIntent(
	submission: Submission,
	options: {
		handlers: Record<string, IntentHandler<any, any>>;
		intent: UnknownIntent | undefined;
		allowMissingItems?: ParseSubmissionOptions['allowMissingItems'];
	},
): Record<string, FormValue> | undefined {
	const handlers = options.handlers;
	const intent = options.intent;
	const handler = intent ? handlers[intent.type] : null;

	if (!intent || !handler?.resolve) {
		return submission.payload;
	}

	const value = handler.resolve({
		value: submission.payload,
		payload: intent.payload,
	});

	// Intents can't leave a list missing an item either
	checkMissingItems(value, options.allowMissingItems);

	return value;
}

export function applyIntent<ErrorShape>(
	result: SubmissionResult<ErrorShape>,
	intent: UnknownIntent | undefined,
	options: {
		handlers: Record<string, IntentHandler<any, any>>;
	},
): SubmissionResult<ErrorShape> {
	if (intent) {
		const handler = options.handlers[intent.type];

		if (handler?.apply) {
			return handler.apply({
				result,
				payload: intent.payload,
			});
		}
	}

	return result;
}

export function insertItem<Item>(
	list: Array<Item>,
	item: Item,
	index: number,
): void {
	list.splice(index, 0, item);
}

export function removeItem(list: Array<unknown>, index: number): void {
	list.splice(index, 1);
}

export function reorderItems(
	list: Array<unknown>,
	fromIndex: number,
	toIndex: number,
): void {
	list.splice(toIndex, 0, ...list.splice(fromIndex, 1));
}

/**
 * Updates list keys by removing child keys and optionally transforming remaining keys.
 */
export function updateListKeys(
	keys: Record<string, string[]> = {},
	keyToBeRemoved: string,
	updateKey?: (key: string) => string | null,
): Record<string, string[]> {
	const basePath = parsePath(keyToBeRemoved);
	return transformKeys(keys, (field) =>
		getRelativePath(field, basePath) !== null
			? null
			: (updateKey?.(field) ?? field),
	);
}

export const submit = defineIntent<SubmitIntent>({
	parse(...args) {
		const [value] = args;

		if (args.length > 1 || !isOptional(value, isString)) {
			throw new Error('Invalid submit intent arguments');
		}

		return value;
	},
	touch() {
		return true;
	},
});

export const reset = defineIntent<ResetIntent>({
	parse(options) {
		if (
			!isOptional(options, isPlainObject) ||
			(!isUndefined(options?.defaultValue) &&
				!isNullable(options?.defaultValue, isPlainObject))
		) {
			throw new Error('Invalid reset intent arguments');
		}

		return options;
	},
	resolve({ payload }) {
		if (payload?.defaultValue === null) {
			return {};
		}

		return payload?.defaultValue;
	},
	apply({ result }) {
		return {
			...result,
			reset: true,
		};
	},
});

export const validate = defineIntent<ValidateIntent>({
	parse(name) {
		if (!isOptional(name, isString)) {
			throw new Error('Invalid validate intent arguments');
		}

		return name;
	},
	touch({ name, payload }) {
		return isPathPrefix(name, payload ?? '');
	},
});

export const update = defineIntent<UpdateIntent>({
	parse(options) {
		if (
			!isPlainObject(options) ||
			!isOptional(options.name, isString) ||
			!isOptional(options.index, isNumber) ||
			isUndefined(options.value)
		) {
			throw new Error('Invalid update intent arguments');
		}

		return options;
	},
	resolve({ value, payload }) {
		const fieldName = appendPath(payload.name, payload.index);
		const nextValue = (payload.value ??
			(fieldName === '' ? {} : null)) as FormValue | null;

		return updatePathValue(value, fieldName, nextValue);
	},
	touch({ name, payload }) {
		return isPathPrefix(name, appendPath(payload.name, payload.index));
	},
});

export const insert = defineIntent<InsertIntent>({
	parse(options) {
		if (
			!isPlainObject(options) ||
			!isString(options.name) ||
			!isOptional(options.index, isNumber) ||
			!isOptional(options.from, isString) ||
			!isOptional(options.onInvalid, (mode) => mode === 'revert')
		) {
			throw new Error('Invalid insert intent arguments');
		}

		return options;
	},
	resolve({ value, payload }) {
		let result = value;
		let itemValue = payload.defaultValue;

		if (payload.from !== undefined) {
			itemValue = getPathValue(result, payload.from);

			// Only clear the source field if it has a value, as writing to a path that doesn't
			// exist could create a list that skips indexes
			if (itemValue !== undefined) {
				result = updatePathValue(result, payload.from, '');
			}
		}

		const list = Array.from(getPathArray(result, payload.name));
		insertItem(list, itemValue, payload.index ?? list.length);
		return updatePathValue(result, payload.name, list);
	},
	apply({ result, payload }) {
		// Warn if validation result is not yet available
		if (
			typeof result.error === 'undefined' &&
			(payload.onInvalid || payload.from)
		) {
			// eslint-disable-next-line no-console
			console.warn(
				'intent.insert() with `onInvalid` or `from` requires the validation result to be available synchronously. ' +
					'These options are ignored because the error is not yet known.',
			);
			return result;
		}

		// Own keys only, so a name like `toString` doesn't read the built-in one.
		// An item path ends with an index, so it can't match one.
		const fieldErrors = result.error?.fieldErrors ?? {};
		const listError = Object.prototype.hasOwnProperty.call(
			fieldErrors,
			payload.name,
		)
			? fieldErrors[payload.name]
			: undefined;

		if (payload.onInvalid === 'revert' && listError != null) {
			return {
				...result,
				targetValue: undefined,
			};
		}

		if (payload.from !== undefined) {
			const index =
				payload.index ??
				getPathArray(result.submission.payload, payload.name).length;
			const insertedItemPath = appendPath(payload.name, index);
			const insertedItemError = fieldErrors[insertedItemPath];
			const fromFieldError = Object.prototype.hasOwnProperty.call(
				fieldErrors,
				payload.from,
			)
				? fieldErrors[payload.from]
				: undefined;

			if (fromFieldError != null) {
				return {
					...result,
					targetValue: undefined,
					error: {
						formErrors: result.error?.formErrors ?? null,
						fieldErrors: {
							...result.error?.fieldErrors,
							[insertedItemPath]: null,
						},
					},
				};
			}

			if (insertedItemError != null) {
				return {
					...result,
					targetValue: undefined,
					error: {
						formErrors: result.error?.formErrors ?? null,
						fieldErrors: {
							...result.error?.fieldErrors,
							[payload.from]: insertedItemError,
							[insertedItemPath]: null,
						},
					},
				};
			}
		}

		return result;
	},
	touch({ name, payload }) {
		return name === payload.name || name === payload.from;
	},
	move({ name, payload, status }) {
		if (status !== 'applied' || typeof payload.index === 'undefined') {
			return name;
		}

		return updatePathIndex(name, payload.name, (currentIndex) =>
			payload.index !== undefined && payload.index <= currentIndex
				? currentIndex + 1
				: currentIndex,
		);
	},
});

export const remove = defineIntent<RemoveIntent>({
	parse(options) {
		if (
			!isPlainObject(options) ||
			!isString(options.name) ||
			!isNumber(options.index) ||
			!isOptional(options.onInvalid, (v) => v === 'revert' || v === 'insert')
		) {
			throw new Error('Invalid remove intent arguments');
		}

		return options;
	},
	resolve({ value, payload }) {
		const list = Array.from(getPathArray(value, payload.name));
		removeItem(list, payload.index);
		return updatePathValue(value, payload.name, list);
	},
	apply({ result, payload }) {
		// Warn if validation result is not yet available
		if (typeof result.error === 'undefined' && payload.onInvalid) {
			// eslint-disable-next-line no-console
			console.warn(
				'intent.remove() with `onInvalid` requires the validation result to be available synchronously. ' +
					'This option is ignored because the error is not yet known.',
			);
			return result;
		}

		// Own keys only, so a list named like `toString` doesn't read the built-in one
		const fieldErrors = result.error?.fieldErrors ?? {};

		if (
			result.targetValue &&
			Object.prototype.hasOwnProperty.call(fieldErrors, payload.name) &&
			fieldErrors[payload.name]
		) {
			switch (payload.onInvalid) {
				case 'revert':
					return {
						...result,
						targetValue: undefined,
					};
				case 'insert': {
					const list = Array.from(
						getPathArray(result.targetValue, payload.name),
					);
					insertItem(list, payload.defaultValue, list.length);
					return {
						...result,
						targetValue: updatePathValue(
							result.targetValue,
							payload.name,
							list,
						),
					};
				}
			}
		}

		return result;
	},
	touch({ name, payload }) {
		return name === payload.name;
	},
	move({ name, payload, status }) {
		if (status === 'reverted') {
			return name;
		}

		return updatePathIndex(name, payload.name, (currentIndex) => {
			if (payload.index === currentIndex) {
				return null;
			}

			return payload.index < currentIndex ? currentIndex - 1 : currentIndex;
		});
	},
});

export const reorder = defineIntent<ReorderIntent>({
	parse(options) {
		if (
			!isPlainObject(options) ||
			!isString(options.name) ||
			!isNumber(options.from) ||
			!isNumber(options.to)
		) {
			throw new Error('Invalid reorder intent arguments');
		}

		return options;
	},
	resolve({ value, payload }) {
		const list = Array.from(getPathArray(value, payload.name));
		reorderItems(list, payload.from, payload.to);
		return updatePathValue(value, payload.name, list);
	},
	touch({ name, payload }) {
		return name === payload.name;
	},
	move({ name, payload }) {
		return updatePathIndex(name, payload.name, (currentIndex) => {
			if (payload.from === payload.to) {
				return currentIndex;
			}

			if (currentIndex === payload.from) {
				return payload.to;
			}

			if (payload.from < payload.to) {
				return currentIndex > payload.from && currentIndex <= payload.to
					? currentIndex - 1
					: currentIndex;
			}

			return currentIndex >= payload.to && currentIndex < payload.from
				? currentIndex + 1
				: currentIndex;
		});
	},
});

/**
 * Default Intent handlers
 * - reset: clears form data
 * - validate: marks fields as touched for validation display
 * - update: updates specific field values
 * - insert/remove/reorder: manages array field operations
 */
export const defaultIntentHandlers: DefaultIntentHandlers = {
	submit,
	reset,
	validate,
	update,
	insert,
	remove,
	reorder,
};

/**
 * Parses and resolves a submission payload using the default form intent handlers.
 * Throws a `ParseError` if the form intent is invalid.
 *
 * See https://conform.guide/api/react/future/resolveSubmission
 */
export function resolveSubmission<
	IntentHandlers extends Record<string, IntentHandler<any, any>> = {},
>(
	submission: Submission,
	options?: {
		handlers?: IntentHandlers;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): {
	intent:
		| FormIntent<Record<string, any>, DefaultIntentHandlers & IntentHandlers>
		| { type: 'submit'; payload: string | undefined };
	targetValue: Record<string, FormValue> | undefined;
} {
	const handlers = mergeIntentHandlers(
		defaultIntentHandlers,
		options?.handlers,
	);
	const intent = parseIntent(submission.intent, { handlers });

	if (!intent) {
		throw new ParseError('INVALID_INTENT', 'Invalid form intent');
	}

	try {
		const targetValue = resolveIntent(submission, {
			handlers,
			intent,
			allowMissingItems: options?.allowMissingItems,
		});

		return {
			intent,
			targetValue,
		};
	} catch (error) {
		// e.g. an intent that would leave a list missing an item. An error from a
		// custom handler is left as is, as it may come from a bug in the app.
		if (
			isParseError(error) ||
			handlers[intent.type] !==
				defaultIntentHandlers[intent.type as keyof DefaultIntentHandlers]
		) {
			throw error;
		}

		throw new ParseError(
			'INVALID_INTENT',
			error instanceof Error ? error.message : String(error),
		);
	}
}
