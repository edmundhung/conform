import {
	type FieldName,
	appendPath,
	formatPath,
	parsePath,
	getRelativePath,
	getParentPaths,
	getPathValue,
	normalize,
	deepEqual,
	FormError,
	isPlainObject,
	type SubmissionResult,
} from './base';
import type {
	FieldMetadata,
	Fieldset,
	FormContext,
	FormMetadata,
	FormState,
	FormAction,
	UnknownIntent,
	IntentHandler,
	BaseFieldMetadata,
	BaseFormMetadata,
	DefineConditionalField,
	ApplyStatus,
	CustomStateHandler,
	FormCustomState,
} from './types';
import { getErrorKeys } from './errors';
import { generateUniqueKey, getPathArray, merge, when } from './util';

export function initializeState<
	ErrorShape = any,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	> = {},
>(options?: {
	defaultValue?: Record<string, unknown> | null | undefined;
	resetKey?: string | undefined;
	customStateHandlers?: CustomStateHandlers | undefined;
	lastCustomState?: FormCustomState<CustomStateHandlers> | undefined;
	result?: SubmissionResult<ErrorShape> | undefined;
}): FormState<ErrorShape, FormCustomState<CustomStateHandlers>> {
	return {
		resetKey: options?.resetKey ?? generateUniqueKey(),
		listKeys: {},
		defaultValue: options?.defaultValue ?? {},
		targetValue: null,
		serverValue: null,
		serverError: null,
		clientError: null,
		touchedFields: [],
		customState: initializeCustomState({
			handlers: options?.customStateHandlers,
			currentState: options?.lastCustomState,
			result: options?.result,
		}),
	};
}

/**
 * Updates form state based on action type:
 * - Client actions: update target value and client errors
 * - Server actions: update server errors and clear client errors, with optional target value
 * - Initialize: set initial server value
 */
export function updateState<
	ErrorShape,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	> = {},
>(
	state: FormState<ErrorShape, FormCustomState<CustomStateHandlers>>,
	action: FormAction<
		ErrorShape,
		UnknownIntent,
		{
			intentHandlers: Record<string, IntentHandler<any, any>>;
			customStateHandlers: CustomStateHandlers | undefined;
			status: ApplyStatus;
			reset: () => FormState<ErrorShape, FormCustomState<CustomStateHandlers>>;
		}
	>,
): FormState<ErrorShape, FormCustomState<CustomStateHandlers>> {
	if (action.result.reset) {
		return action.ctx.reset();
	}

	const value = action.result.targetValue ?? action.result.submission.payload;
	const isClientAction =
		action.type === 'client' || action.type === 'client:async';
	const hasIntentEffects =
		action.type !== 'server' && action.type !== 'client:async';

	// Apply the form error and target value from the result first
	state = isClientAction
		? merge(state, {
				targetValue:
					action.type === 'client'
						? (action.result.targetValue ?? state.targetValue)
						: state.targetValue,
				serverValue:
					action.type === 'client' && action.result.targetValue
						? null
						: state.serverValue,
				// Update client error only if the error is different from the previous one to minimize unnecessary re-renders
				clientError:
					typeof action.result.error !== 'undefined' &&
					!deepEqual(state.clientError, action.result.error)
						? action.result.error
						: state.clientError,
				// Reset server error if form value is changed
				serverError:
					typeof action.result.error !== 'undefined' &&
					!deepEqual(state.serverValue, value)
						? null
						: state.serverError,
			})
		: merge(state, {
				// Clear client error to avoid showing stale errors
				clientError: null,
				// Update server error if the error is defined.
				// There is no need to check if the error is different as we are updating other states as well
				serverError:
					typeof action.result.error !== 'undefined'
						? action.result.error
						: state.serverError,
				listKeys:
					action.type === 'server' && action.result.targetValue
						? pruneListKeys(state.listKeys, action.result.targetValue)
						: state.listKeys,
				targetValue:
					action.type === 'server' && action.result.targetValue
						? action.result.targetValue
						: state.targetValue,
				// Keep track of the value that the serverError is based on
				serverValue: !deepEqual(state.serverValue, value)
					? value
					: state.serverValue,
			});
	// Validate the whole form if no intent is provided (default submission)
	const intent = action.intent ?? { type: 'validate' };
	const handler = action.ctx.intentHandlers?.[intent.type];

	if (handler && action.type === 'client' && hasIntentEffects) {
		if (typeof handler.move === 'function') {
			const handleMove = handler.move;
			state = moveState(
				state,
				action.result.submission.payload,
				value,
				(name) =>
					handleMove({
						name,
						payload: intent.payload,
						status: action.ctx.status,
						targetValue: action.result.targetValue,
					}),
			);
		} else if (typeof handler.resolve === 'function') {
			state = invalidateState(state, action.result.submission.payload, value);
		}
	}

	if (
		handler &&
		action.type !== 'server' &&
		hasIntentEffects &&
		typeof handler.touch === 'function'
	) {
		const touchedFields = new Set(state.touchedFields);
		const touchedFieldCount = touchedFields.size;

		for (const name of getFields(action.result)) {
			if (handler.touch({ name, payload: intent.payload })) {
				touchedFields.add(name);
			}
		}

		state = merge(state, {
			touchedFields:
				touchedFields.size > touchedFieldCount
					? Array.from(touchedFields)
					: state.touchedFields,
		});
	}

	return merge(state, {
		customState: updateCustomState(state.customState, action, {
			handlers: action.ctx.customStateHandlers,
		}),
	});
}

export function getFields<ErrorShape>(
	result: SubmissionResult<ErrorShape>,
): string[] {
	let fields = result.submission.fields;

	if (result.error) {
		fields = fields.concat(Object.keys(result.error.fieldErrors));
	}

	const fieldsSet = new Set(['']);

	for (const field of fields) {
		let name = '';

		for (const segment of parseFieldName(field) ?? []) {
			name = appendPath(name, segment);
			fieldsSet.add(name);
		}
	}

	return Array.from(fieldsSet);
}

/**
 * Returns the segments of a field name, or `null` if it isn't a valid one.
 * Error keys come from the schema, so a value sent with a crafted intent can
 * make one longer or deeper than a field name can be.
 */
function parseFieldName(name: string): Array<string | number> | null {
	try {
		return parsePath(name);
	} catch {
		return null;
	}
}

export function getApplyStatus(
	baseTargetValue: Record<string, unknown> | undefined,
	finalTargetValue: Record<string, unknown> | undefined,
): ApplyStatus {
	if (baseTargetValue === finalTargetValue) {
		return 'applied';
	}

	return typeof finalTargetValue === 'undefined' ? 'reverted' : 'modified';
}

/**
 * Fallback state transition for intents that change the payload shape without
 * providing a `move()` mapping. It drops list keys and touched fields under
 * changed paths so stale client state does not point at the wrong fields.
 */
export function invalidateState<
	ErrorShape,
	CustomState extends Record<string, unknown> = Record<string, unknown>,
>(
	state: FormState<ErrorShape, CustomState>,
	previousValue: Record<string, unknown>,
	nextValue: Record<string, unknown>,
): FormState<ErrorShape, CustomState> {
	if (previousValue === nextValue) {
		return state;
	}

	const changedPaths: Array<Array<string | number>> = [];
	const stack: Array<{
		previousValue: unknown;
		nextValue: unknown;
		name: string;
	}> = [{ previousValue, nextValue, name: '' }];

	while (stack.length > 0) {
		const current = stack.pop();

		if (!current) {
			break;
		}

		if (Object.is(current.previousValue, current.nextValue)) {
			continue;
		}

		if (
			isPlainObject(current.previousValue) &&
			isPlainObject(current.nextValue)
		) {
			for (const key of new Set([
				...Object.keys(current.previousValue),
				...Object.keys(current.nextValue),
			])) {
				stack.push({
					previousValue: current.previousValue[key],
					nextValue: current.nextValue[key],
					name: appendPath(current.name, key),
				});
			}

			continue;
		}

		changedPaths.push(parsePath(current.name));
	}

	if (changedPaths.length === 0) {
		return state;
	}

	function isUnchanged(name: string) {
		const path = parsePath(name);

		return !changedPaths.some(
			(basePath) => getRelativePath(path, basePath) !== null,
		);
	}

	const entries = Object.entries(state.listKeys);
	const listKeys = entries.filter(([name]) => isUnchanged(name));
	const touchedFields = state.touchedFields.filter(isUnchanged);

	return merge(state, {
		listKeys:
			listKeys.length === entries.length
				? state.listKeys
				: Object.fromEntries(listKeys),
		touchedFields:
			touchedFields.length === state.touchedFields.length
				? state.touchedFields
				: touchedFields,
	});
}

/**
 * Preserves list keys and touched fields for intents that can map old field
 * paths to new ones, such as insert, remove, and reorder.
 */
export function moveState<
	ErrorShape,
	CustomState extends Record<string, unknown> = Record<string, unknown>,
>(
	state: FormState<ErrorShape, CustomState>,
	previousValue: Record<string, unknown>,
	nextValue: Record<string, unknown>,
	move: (name: string) => string | null,
): FormState<ErrorShape, CustomState> {
	if (previousValue === nextValue) {
		return state;
	}

	function collectListEntries(
		value: unknown,
		name = '',
		entries: string[] = [],
	): string[] {
		if (Array.isArray(value)) {
			entries.push(name);

			for (let index = 0; index < value.length; index++) {
				collectListEntries(value[index], appendPath(name, index), entries);
			}
		} else if (isPlainObject(value)) {
			for (const [key, childValue] of Object.entries(value)) {
				collectListEntries(childValue, appendPath(name, key), entries);
			}
		}

		return entries;
	}

	function getListEntry(name: string | null): {
		name: string;
		index: number;
	} | null {
		if (name === null) {
			return null;
		}

		const paths = parsePath(name);
		const index = paths[paths.length - 1];

		if (typeof index !== 'number') {
			return null;
		}

		return {
			name: formatPath(paths.slice(0, -1)),
			index,
		};
	}

	const targetSlots = new Map<string, Array<string | undefined>>();

	const getTargetSlots = (listName: string): Array<string | undefined> => {
		let slots = targetSlots.get(listName);

		if (!slots) {
			slots = Array.from<unknown, string | undefined>(
				{ length: getPathArray(nextValue, listName).length },
				() => undefined,
			);
			targetSlots.set(listName, slots);
		}

		return slots;
	};

	for (const listName of collectListEntries(previousValue)) {
		// Own keys only, so a list named like `toString` doesn't read the built-in one
		const sourceKeys =
			(Object.prototype.hasOwnProperty.call(state.listKeys, listName)
				? state.listKeys[listName]
				: undefined) ??
			getDefaultListKey(state.resetKey, previousValue, listName);

		for (let index = 0; index < sourceKeys.length; index++) {
			const entry = getListEntry(move(appendPath(listName, index)));

			if (!entry) {
				continue;
			}

			const target = getTargetSlots(entry.name);

			if (entry.index >= target.length) {
				continue;
			}

			target[entry.index] ??= sourceKeys[index];
		}
	}

	let touchedFields = state.touchedFields;

	for (const [index, currentName] of state.touchedFields.entries()) {
		const movedName = move(currentName);

		if (movedName === currentName) {
			continue;
		}

		touchedFields = state.touchedFields.slice(0, index);

		if (movedName !== null) {
			touchedFields.push(movedName);
		}

		for (const nextName of state.touchedFields.slice(index + 1)) {
			const movedName = move(nextName);

			if (movedName !== null) {
				touchedFields.push(movedName);
			}
		}

		break;
	}

	let changed = false;

	const result: Record<string, string[]> = {};
	const listNames = new Set([
		...Object.keys(state.listKeys),
		...targetSlots.keys(),
	]);

	for (const listName of listNames) {
		const keys = targetSlots.get(listName);
		const currentKeys = Object.prototype.hasOwnProperty.call(
			state.listKeys,
			listName,
		)
			? state.listKeys[listName]
			: undefined;

		if (!keys) {
			changed = true;
			continue;
		}

		const nextKeys = keys.map((key) => key ?? generateUniqueKey());
		const defaultKeys = getDefaultListKey(state.resetKey, nextValue, listName);

		if (deepEqual(nextKeys, defaultKeys)) {
			changed ||= typeof currentKeys !== 'undefined';
			continue;
		}

		if (currentKeys && deepEqual(currentKeys, nextKeys)) {
			result[listName] = currentKeys;
			continue;
		}

		result[listName] = nextKeys;
		changed = true;
	}

	return merge(state, {
		listKeys: changed ? result : state.listKeys,
		touchedFields,
	});
}

/**
 * Removes list keys where array length has changed to force regeneration.
 * Minimizes UI state loss by only invalidating keys when necessary.
 */
export function pruneListKeys(
	listKeys: Record<string, string[]>,
	targetValue: Record<string, unknown>,
): Record<string, string[]> {
	let result = listKeys;

	for (const [name, keys] of Object.entries(listKeys)) {
		const list = getPathValue(targetValue, name);

		// Reset list keys only if the length has changed or it's no longer a list
		// to minimize potential UI state loss due to key changes
		if (!Array.isArray(list) || keys.length !== list.length) {
			// Create a shallow copy to avoid mutating the original object
			if (result === listKeys) {
				result = { ...result };
			}

			// Remove the list key to force regeneration
			delete result[name];
		}
	}

	return result;
}

export function getDefaultPayload(
	context: FormContext<any>,
	name: string,
): unknown {
	const value = getPathValue(
		context.state.serverValue ??
			context.state.targetValue ??
			context.state.defaultValue,
		name,
	);

	if (value === null) {
		return null;
	}

	return normalize(value, {
		serialize: context.serialize,
		stripEmptyValue: false,
		name,
	});
}

export function getDefaultValue(
	context: FormContext<any>,
	name: string,
): string {
	const value = getPathValue(
		context.state.serverValue ??
			context.state.targetValue ??
			context.state.defaultValue,
		name,
	);
	const serializedValue = context.serialize(value, {
		name,
	});

	if (typeof serializedValue === 'string') {
		return serializedValue;
	}

	return '';
}

export function getDefaultOptions(
	context: FormContext<any>,
	name: string,
): string[] {
	const value = getPathValue(
		context.state.serverValue ??
			context.state.targetValue ??
			context.state.defaultValue,
		name,
	);
	const serializedValue = context.serialize(value, { name });

	if (
		Array.isArray(serializedValue) &&
		serializedValue.every((item) => typeof item === 'string')
	) {
		return serializedValue;
	}

	if (typeof serializedValue === 'string') {
		return [serializedValue];
	}

	return [];
}

export function isDefaultChecked(
	context: FormContext<any>,
	name: string,
): boolean {
	const value = getPathValue(
		context.state.serverValue ??
			context.state.targetValue ??
			context.state.defaultValue,
		name,
	);
	const serializedValue = context.serialize(value, { name });

	if (typeof serializedValue === 'string') {
		return serializedValue === context.serialize(true, { name });
	}

	return false;
}

const touchedNamesCache = new WeakMap<string[], Set<string>>();

/**
 * Determine if the field is touched
 *
 * This checks if the field is in the list of touched fields,
 * or if there is any child field that is touched, i.e. form / fieldset
 */
export function isTouched(state: FormState<any>, name = '') {
	let touchedNames = touchedNamesCache.get(state.touchedFields);

	if (!touchedNames) {
		touchedNames = new Set();

		// Collect each touched field with its parents once per list,
		// e.g. `items[0].name` also marks `items[0]`, `items` and the form
		for (const field of state.touchedFields) {
			for (const name of [field, ...getParentPaths(field)]) {
				if (touchedNames.has(name)) {
					break;
				}

				touchedNames.add(name);
			}
		}

		touchedNamesCache.set(state.touchedFields, touchedNames);
	}

	return touchedNames.has(name);
}

export function getDefaultListKey(
	prefix: string,
	initialValue: Record<string, unknown> | null,
	name: string,
): string[] {
	const list = getPathValue(initialValue, name);

	// The value can come from a submission or a link, e.g. `?items=x`,
	// so anything other than a list is rendered as an empty one
	if (!Array.isArray(list)) {
		return [];
	}

	return list.map((_, index) => `${prefix}-${appendPath(name, index)}`);
}

export function getListKey(context: FormContext<any>, name: string): string[] {
	const listKeys = context.state.listKeys;

	// Own keys only, so a list named like `toString` doesn't read the built-in one
	return (
		(Object.prototype.hasOwnProperty.call(listKeys, name)
			? listKeys[name]
			: undefined) ??
		getDefaultListKey(
			context.state.resetKey,
			context.state.serverValue ??
				context.state.targetValue ??
				context.state.defaultValue,
			name,
		)
	);
}

export function getErrors<ErrorShape>(
	state: FormState<ErrorShape>,
	name?: string,
): ErrorShape | undefined {
	const error = state.serverError ?? state.clientError;

	if (!error || !isTouched(state, name)) {
		return;
	}

	// Own keys only, so a field named like `toString` doesn't read the built-in one
	const errors = name
		? Object.prototype.hasOwnProperty.call(error.fieldErrors, name)
			? error.fieldErrors[name]
			: undefined
		: error.formErrors;

	if (errors != null) {
		return errors;
	}
}

export function getFieldErrors<ErrorShape>(
	state: FormState<ErrorShape>,
	name?: string,
) {
	const result: Record<string, ErrorShape> = {};
	const error = state.serverError ?? state.clientError;

	if (error) {
		const basePath = parsePath(name);

		for (const field of getErrorKeys(error.fieldErrors, name)) {
			const segments = parseFieldName(field);
			const relativePath = segments && getRelativePath(segments, basePath);

			// Only include errors for specified field's children
			if (!relativePath || relativePath.length === 0) {
				continue;
			}

			const error = getErrors(state, field);

			if (typeof error !== 'undefined') {
				result[formatPath(relativePath)] = error;
			}
		}
	}

	return result;
}

/**
 * Checks if fieldErrors contains any errors at the given name or any child path.
 */
export function hasFieldError<ErrorShape>(
	error: FormError<ErrorShape>,
	name: string,
): boolean {
	return getErrorKeys(error.fieldErrors, name).some(
		(field) => error.fieldErrors[field] !== null,
	);
}

export function isValid(state: FormState<any>, name?: string): boolean {
	const error = state.serverError ?? state.clientError;

	// If there is no error, it must be valid
	if (!error) {
		return true;
	}

	// Only check the field and its children
	for (const field of getErrorKeys(error.fieldErrors, name)) {
		// If the field is not touched, we don't consider its error
		const error = getErrors(state, field);

		if (error) {
			return false;
		}
	}

	// Make sure there is no form error when checking the whole form
	if (!name) {
		return !getErrors(state);
	}

	return true;
}

/** Copies the properties of `extra`, getters included, onto an object inheriting from `target` */
function inherit<Target extends object, Extra extends object>(
	target: Target,
	extra: Extra,
): Target & Extra {
	return Object.create(target, Object.getOwnPropertyDescriptors(extra));
}

export function getFormMetadata<
	ErrorShape,
	CustomFormMetadata extends Record<string, unknown> = {},
	CustomFieldMetadata extends Record<string, unknown> = {},
	CustomState extends Record<string, unknown> = {},
	ExtraMetadata extends Record<string, unknown> = {},
	FormShape = unknown,
>(
	context: FormContext<ErrorShape, CustomState>,
	options?: {
		/** More properties for the base metadata, which the extensions see */
		extraMetadata?: ExtraMetadata | undefined;
		extendFormMetadata?:
			| ((
					metadata: BaseFormMetadata<ErrorShape, CustomState> & ExtraMetadata,
			  ) => CustomFormMetadata)
			| undefined;
		extendFieldMetadata?:
			| ExtendFieldMetadata<
					ErrorShape,
					CustomFieldMetadata,
					BaseFormMetadata<ErrorShape, CustomState> & ExtraMetadata
			  >
			| undefined;
	},
): FormMetadata<
	ErrorShape,
	ExtraMetadata & CustomFormMetadata,
	CustomFieldMetadata,
	CustomState,
	FormShape
> {
	const extendFieldMetadata = options?.extendFieldMetadata;
	const metadata: BaseFormMetadata<ErrorShape, CustomState> = {
		key: context.state.resetKey,
		id: context.formId,
		intentName: context.intentName,
		errorId: `${context.formId}-form-error`,
		descriptionId: `${context.formId}-form-description`,
		defaultValue: context.state.defaultValue,
		get customState() {
			return context.state.customState;
		},
		get errors() {
			return getErrors(context.state);
		},
		get fieldErrors() {
			return getFieldErrors(context.state);
		},
		get touched() {
			return isTouched(context.state);
		},
		get valid() {
			return isValid(context.state);
		},
		getField(name) {
			return getField(context, { name, extendFieldMetadata, form });
		},
		getFieldset<FieldShape>(name?: FieldName<FieldShape>) {
			return getFieldset<
				keyof NonNullable<FieldShape> extends never ? unknown : FieldShape,
				ErrorShape,
				CustomFieldMetadata,
				typeof form
			>(context, { name, extendFieldMetadata, form });
		},
		getFieldList(name) {
			return getFieldList(context, { name, extendFieldMetadata, form });
		},
	};
	// What the extensions see: field extensions get it as `ctx.form`
	const form: BaseFormMetadata<ErrorShape, CustomState> & ExtraMetadata =
		inherit(metadata, options?.extraMetadata ?? ({} as ExtraMetadata));

	return inherit(
		form,
		options?.extendFormMetadata?.(form) ?? {},
	) as FormMetadata<
		ErrorShape,
		ExtraMetadata & CustomFormMetadata,
		CustomFieldMetadata,
		CustomState,
		FormShape
	>;
}

type ExtendFieldMetadata<ErrorShape, CustomFieldMetadata, Form> = <FieldShape>(
	metadata: BaseFieldMetadata<FieldShape, ErrorShape>,
	ctx: {
		form: Form;
		when: DefineConditionalField;
	},
) => CustomFieldMetadata;

export function getField<
	FieldShape,
	ErrorShape = string,
	CustomFieldMetadata extends Record<string, unknown> = {},
	Form = BaseFormMetadata<ErrorShape>,
>(
	context: FormContext<ErrorShape, any>,
	options: {
		name: FieldName<FieldShape>;
		extendFieldMetadata?:
			| ExtendFieldMetadata<ErrorShape, CustomFieldMetadata, Form>
			| undefined;
		/** The form metadata field extensions see as `ctx.form` */
		form: Form;
		key?: string | undefined;
	},
): FieldMetadata<FieldShape, ErrorShape, CustomFieldMetadata> {
	const { key, name, extendFieldMetadata, form } = options;
	const id = `${context.formId}-field-${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
	const constraint = context.constraint?.[name];
	const metadata: BaseFieldMetadata<FieldShape, ErrorShape> = {
		key,
		name,
		id,
		descriptionId: `${id}-description`,
		errorId: `${id}-error`,
		formId: context.formId,
		required: constraint?.required,
		minLength: constraint?.minLength,
		maxLength: constraint?.maxLength,
		pattern: constraint?.pattern,
		min: constraint?.min,
		max: constraint?.max,
		step: constraint?.step,
		multiple: constraint?.multiple,
		accept: constraint?.accept,
		get defaultValue() {
			return getDefaultValue(context, name);
		},
		get defaultOptions() {
			return getDefaultOptions(context, name);
		},
		get defaultChecked() {
			return isDefaultChecked(context, name);
		},
		get defaultPayload() {
			return getDefaultPayload(context, name);
		},
		get touched() {
			return isTouched(context.state, name);
		},
		get valid() {
			return isValid(context.state, name);
		},
		get errors() {
			return getErrors(context.state, name);
		},
		get fieldErrors() {
			return getFieldErrors(context.state, name);
		},
		get ariaInvalid() {
			return !this.valid ? true : undefined;
		},
		get ariaDescribedBy() {
			return !this.valid ? this.errorId : undefined;
		},
		getFieldset() {
			return getFieldset(context, {
				name: name as string,
				extendFieldMetadata,
				form,
			});
		},
		// @ts-expect-error The return type includes CustomFieldMetadata which BaseFieldMetadata
		// doesn't account for. This is a type-level limitation; runtime behavior is correct.
		getFieldList() {
			return getFieldList(context, {
				name,
				extendFieldMetadata,
				form,
			});
		},
	};

	const customMetadata = extendFieldMetadata?.(metadata, { form, when }) ?? {};
	const descriptors = Object.getOwnPropertyDescriptors(customMetadata);
	const extended = Object.create(metadata);
	Object.defineProperties(extended, descriptors);

	return extended as FieldMetadata<FieldShape, ErrorShape, CustomFieldMetadata>;
}

/**
 * Creates a proxy that dynamically generates field objects when properties are accessed.
 */
export function getFieldset<
	FieldShape = Record<string, any>,
	ErrorShape = string,
	CustomFieldMetadata extends Record<string, unknown> = {},
	Form = BaseFormMetadata<ErrorShape>,
>(
	context: FormContext<ErrorShape, any>,
	options: {
		name?: FieldName<FieldShape> | undefined;
		extendFieldMetadata?:
			| ExtendFieldMetadata<ErrorShape, CustomFieldMetadata, Form>
			| undefined;
		form: Form;
	},
): Fieldset<FieldShape, ErrorShape, CustomFieldMetadata> {
	const fields = new Map<
		string,
		FieldMetadata<unknown, ErrorShape, CustomFieldMetadata>
	>();

	return new Proxy({} as any, {
		get(target, name, receiver) {
			if (typeof name === 'string') {
				const existing = fields.get(name);

				if (existing) {
					return existing;
				}

				const field = getField(context, {
					name: appendPath(options?.name, name),
					extendFieldMetadata: options.extendFieldMetadata,
					form: options.form,
				});

				fields.set(name, field);
				return field;
			}

			return Reflect.get(target, name, receiver);
		},
	});
}

/**
 * Creates an array of field objects for list/array inputs
 */
export function getFieldList<
	FieldShape = Array<any>,
	ErrorShape = string,
	CustomFieldMetadata extends Record<string, unknown> = {},
	Form = BaseFormMetadata<ErrorShape>,
>(
	context: FormContext<ErrorShape, any>,
	options: {
		name: FieldName<FieldShape>;
		extendFieldMetadata?:
			| ExtendFieldMetadata<ErrorShape, CustomFieldMetadata, Form>
			| undefined;
		form: Form;
	},
): FieldMetadata<
	[FieldShape] extends [Array<infer ItemShape> | null | undefined]
		? ItemShape
		: unknown,
	ErrorShape,
	CustomFieldMetadata
>[] {
	const keys = getListKey(context, options.name);

	return keys.map((key, index) => {
		return getField<
			[FieldShape] extends [Array<infer ItemShape> | null | undefined]
				? ItemShape
				: unknown,
			ErrorShape,
			CustomFieldMetadata,
			Form
		>(context, {
			name: appendPath(options.name, index),
			extendFieldMetadata: options.extendFieldMetadata,
			form: options.form,
			key,
		});
	});
}

export function defineCustomState<
	State,
	CustomIntentHandlers extends Record<string, IntentHandler<any, any>> = {},
	ErrorShape = any,
>(
	definition: CustomStateHandler<State, CustomIntentHandlers, ErrorShape>,
): CustomStateHandler<State, CustomIntentHandlers, ErrorShape> {
	return definition;
}

export function mergeCustomStateHandlers<
	GlobalCustomState extends
		| Record<string, CustomStateHandler<any, any, any>>
		| undefined,
	InlineCustomState extends
		| Record<string, CustomStateHandler<any, any, any>>
		| undefined,
>(
	globalCustomState: GlobalCustomState,
	inlineCustomState: InlineCustomState,
): GlobalCustomState & InlineCustomState {
	if (globalCustomState && inlineCustomState) {
		for (const key of Object.keys(inlineCustomState)) {
			if (Object.prototype.hasOwnProperty.call(globalCustomState, key)) {
				throw new Error(`Duplicate custom state key "${key}"`);
			}
		}
	}

	return {
		...globalCustomState,
		...inlineCustomState,
	};
}

export function initializeCustomState<
	ErrorShape,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	>,
>(options: {
	handlers: CustomStateHandlers | undefined;
	currentState?: FormCustomState<CustomStateHandlers> | undefined;
	result?: SubmissionResult<ErrorShape> | undefined;
}): FormCustomState<CustomStateHandlers> {
	return Object.fromEntries(
		Object.entries(options.handlers ?? {}).map(([key, handler]) => {
			if (
				!options.currentState ||
				!Object.prototype.hasOwnProperty.call(options.currentState, key) ||
				handler.reset === undefined ||
				handler.reset === true
			) {
				return [key, handler.initialize()];
			}

			const currentState = options.currentState[key];

			if (typeof handler.reset === 'function') {
				return [key, handler.reset(currentState, { result: options.result })];
			}

			return [key, currentState];
		}),
	) as FormCustomState<CustomStateHandlers>;
}

export function updateCustomState<
	ErrorShape,
	CustomStateHandlers extends Record<
		string,
		CustomStateHandler<any, any, ErrorShape>
	>,
>(
	state: FormCustomState<CustomStateHandlers>,
	action: FormAction<ErrorShape, UnknownIntent>,
	options: {
		handlers: CustomStateHandlers | undefined;
	},
): FormCustomState<CustomStateHandlers> {
	if (!options.handlers) {
		return state;
	}

	const updates = Object.fromEntries(
		Object.entries(options.handlers).map(([key, handler]) => {
			let nextState = state[key];

			if (
				action.type !== 'server' &&
				action.type !== 'client:async' &&
				handler.handleIntent
			) {
				nextState = handler.handleIntent(nextState, {
					intent: action.intent,
					submission: action.result.submission,
				});
			}

			if (handler.handleResult && typeof action.result.error !== 'undefined') {
				nextState = handler.handleResult(nextState, {
					intent: action.intent,
					result: action.result,
					phase:
						action.type === 'client' || action.type === 'client:async'
							? 'client'
							: 'server',
				});
			}

			return [key, nextState];
		}),
	) as FormCustomState<CustomStateHandlers>;

	return merge<typeof state>(state, updates);
}
