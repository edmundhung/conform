import {
	type AnySchema,
	type ArraySchema,
	type ISchema,
	type Lazy,
	type ObjectSchema,
	type TupleSchema,
	isSchema,
	lazy,
} from 'yup';

export type CoercionFunction = (value: unknown) => unknown;

type YupSchema = ISchema<any, any>;

/**
 * A `when()` condition. Yup keeps them in the private `conditions` field and
 * applies them in `resolve()` to pick the schema for the current value.
 */
type Condition = {
	resolve(base: AnySchema, options: unknown): AnySchema;
};

function coerceString(value: unknown, fn: (text: string) => unknown): unknown {
	if (typeof value !== 'string') {
		return value;
	}

	return fn(value);
}

function coerceFile(file: unknown): unknown {
	if (
		typeof File !== 'undefined' &&
		file instanceof File &&
		file.name === '' &&
		file.size === 0
	) {
		return undefined;
	}

	return file;
}

function defaultConvertNumber(text: string): number {
	return text.trim() === '' ? NaN : Number(text);
}

function defaultConvertBoolean(text: string): boolean {
	if (text === 'on') {
		return true;
	}

	throw new Error('Not a boolean');
}

function defaultConvertDate(text: string): Date {
	const date = new Date(text);

	if (isNaN(date.getTime())) {
		throw new Error('Invalid date');
	}

	return date;
}

/**
 * strip → undefined stops, else convert, catch → original string
 */
function createValidationCoercion(
	strip: (value: string) => string | undefined,
	convert: (text: string) => unknown,
): CoercionFunction {
	return (value) =>
		coerceString(value, (text) => {
			const stripped = strip(text);

			if (stripped === undefined) {
				return undefined;
			}

			try {
				return convert(stripped);
			} catch {
				return stripped;
			}
		});
}

/**
 * On error returns a sentinel (e.g. NaN, false) so the type check accepts it.
 * The sentinel is created on each failure, as a date can be modified.
 */
function createStructuralCoercion(
	convert: (text: string) => unknown,
	getSentinel: () => unknown,
): CoercionFunction {
	return (value) =>
		coerceString(value, (text) => {
			try {
				return convert(text);
			} catch {
				return getSentinel();
			}
		});
}

/**
 * Wraps a single value in a list. An empty value becomes `undefined`, so Yup
 * falls back to the list's default, which is an empty list unless set.
 */
function createListCoercion(
	stripEmptyValue: CoercionFunction = (value) => value,
): CoercionFunction {
	return (value) => {
		if (Array.isArray(value)) {
			return value;
		}

		if (stripEmptyValue(value) === undefined) {
			return undefined;
		}

		return [value];
	};
}

/**
 * The default of a coerced list without one. Transforms don't run on
 * `undefined`, and a missing list in form data is an empty one.
 */
export function getEmptyList(): unknown[] {
	return [];
}

/**
 * Accepts sentinel values like NaN and Invalid Date, since
 * `typeof NaN === 'number'` and `Invalid Date instanceof Date`.
 */
const structuralTypeChecks: Record<string, (value: unknown) => boolean> = {
	number: (value) => typeof value === 'number',
	date: (value) => value instanceof Date,
};

/**
 * Every transform added by this module, with the configuration that added it
 * and the transforms it replaced. A schema derived from a coerced one, e.g. by
 * `when()`, keeps the transform and doesn't need it again.
 */
const coercionTransforms = new WeakMap<
	object,
	{
		options: EnableTypeCoercionOptions;
		transforms: AnySchema['transforms'];
	}
>();

type EnableTypeCoercionOptions = {
	/** Coerced version of each schema, including the coerced schemas themselves */
	cache: WeakMap<object, YupSchema>;
	/** Conditions already wrapped to coerce the schema they return */
	conditions: WeakSet<object>;
	/** Returns the coercion function for a schema without inner schemas */
	coerce: (schema: AnySchema) => CoercionFunction | undefined;
	/** Coercion for lists and tuples */
	coerceList: CoercionFunction;
	/** Per-schema escape hatch, see `configureCoercion` */
	customize?: (schema: AnySchema) => CoercionFunction | null;
	/** Whether to skip tests, transforms and defaults */
	structural: boolean;
};

/**
 * Validation mode runs the coercion before the schema's transforms, so it comes
 * before Yup's own casting (e.g. `''` → `NaN` for numbers). Like Yup does for
 * a missing value, the transforms are skipped when the coercion returns
 * `undefined`; older Yup versions would cast it to `NaN` or an invalid date.
 *
 * Structural mode replaces the transforms and removes the tests and default.
 * The type check, optionality and `oneOf()` still apply.
 */
function withCoercion(
	schema: AnySchema,
	fn: CoercionFunction | undefined,
	options: EnableTypeCoercionOptions,
): AnySchema {
	if (!options.structural) {
		const [firstTransform, ...laterTransforms] = schema.transforms;
		const coercion =
			firstTransform !== undefined
				? coercionTransforms.get(firstTransform)
				: undefined;

		if (coercion?.options === options || (!fn && !coercion)) {
			return schema;
		}

		// Replace the coercion added by another configuration, but keep the
		// transforms added after it
		const transforms = coercion
			? [...coercion.transforms, ...laterTransforms]
			: schema.transforms;
		const next = schema.clone();

		// Remove the empty list it added as the default too; it is added back
		// only if this configuration uses the default list coercion
		if (coercion && next.spec.default === getEmptyList) {
			delete next.spec.default;
		}

		if (!fn) {
			next.transforms = transforms;

			return next;
		}

		const transform: AnySchema['transforms'][number] = function (
			value,
			originalValue,
			...rest
		) {
			const coerced = fn(value);

			if (coerced === undefined) {
				return undefined;
			}

			return transforms.reduce(
				(result, transform) =>
					transform.call(this, result, originalValue, ...rest),
				coerced,
			);
		};

		coercionTransforms.set(transform, { options, transforms });
		next.transforms = [transform];

		return next;
	}

	const next = schema.clone();
	const typeCheck = structuralTypeChecks[schema.type];

	next.transforms = fn ? [(value: unknown) => fn(value)] : [];
	next.tests = [];
	delete next.spec.default;

	if (typeCheck) {
		// `_typeCheck` is protected; it is what the type error test checks against
		Object.assign(next, { _typeCheck: typeCheck });
	}

	return next;
}

function coerceObject(
	schema: ObjectSchema<any>,
	options: EnableTypeCoercionOptions,
): AnySchema {
	const fields: Record<string, unknown> = {};
	let changed = false;

	for (const [key, field] of Object.entries(schema.fields)) {
		const coerced = isSchema(field)
			? enableTypeCoercion(field, options)
			: field;

		fields[key] = coerced;
		changed ||= coerced !== field;
	}

	const next: AnySchema = changed
		? schema.shape(fields as Record<string, YupSchema>)
		: schema;

	// The object builds its own default from the fields once its default is removed
	return withCoercion(next, undefined, options);
}

function coerceArray(
	schema: ArraySchema<any, any>,
	options: EnableTypeCoercionOptions,
): AnySchema {
	const innerType = schema.innerType
		? enableTypeCoercion(schema.innerType, options)
		: undefined;
	const list: AnySchema =
		innerType && innerType !== schema.innerType ? schema.of(innerType) : schema;
	const next = withCoercion(list, options.coerceList, options);

	if (next === list || next.spec.default !== undefined) {
		return next;
	}

	next.spec.default = getEmptyList;

	return next;
}

function coerceTuple(
	schema: TupleSchema,
	options: EnableTypeCoercionOptions,
): AnySchema {
	const types = schema.spec.types as YupSchema[];
	const coercedTypes = types.map((type) => enableTypeCoercion(type, options));
	const tuple = coercedTypes.some((type, index) => type !== types[index])
		? schema.clone({ types: coercedTypes } as Partial<TupleSchema['spec']>)
		: schema;

	return withCoercion(tuple, options.coerceList, options);
}

/**
 * Coerces the schema picked by each `when()` condition too, which may be a new
 * schema instead of one derived from the coerced base.
 */
function wrapConditions(
	schema: AnySchema,
	options: EnableTypeCoercionOptions,
): AnySchema {
	// @ts-expect-error `conditions` is private
	const conditions: Condition[] = schema.conditions;

	if (conditions.every((condition) => options.conditions.has(condition))) {
		return schema;
	}

	const next = schema.clone();

	// @ts-expect-error `conditions` is private
	next.conditions = conditions.map((condition) => {
		if (options.conditions.has(condition)) {
			return condition;
		}

		const wrapped: Condition = Object.create(condition);

		wrapped.resolve = (base, resolveOptions) => {
			const resolved = condition.resolve(base, resolveOptions);

			return resolved === base
				? base
				: (enableTypeCoercion(resolved, options) as AnySchema);
		};
		options.conditions.add(wrapped);

		return wrapped;
	});

	return next;
}

/**
 * Reconstruct the provided schema with additional preprocessing steps.
 * Coerces empty values to undefined and transforms strings to the correct type.
 */
function enableTypeCoercion<Schema extends YupSchema>(
	schema: Schema,
	options: EnableTypeCoercionOptions,
): Schema {
	const cached = options.cache.get(schema);

	if (cached) {
		return cached as Schema;
	}

	let result: YupSchema;

	if ((schema as unknown as Lazy<unknown>).type === 'lazy') {
		const original = schema as unknown as Lazy<unknown>;
		const next = lazy((value, resolveOptions) =>
			enableTypeCoercion(
				original.resolve({ ...resolveOptions, value }),
				options,
			),
		);

		next.spec = { ...original.spec };
		result = next;
	} else {
		const yupSchema = schema as unknown as AnySchema;
		const custom = options.customize?.(yupSchema);
		let next: AnySchema;

		if (custom) {
			next = withCoercion(yupSchema, custom, options);
		} else {
			switch (yupSchema.type) {
				case 'object':
					next = coerceObject(yupSchema as ObjectSchema<any>, options);
					break;
				case 'array':
					next = coerceArray(yupSchema as ArraySchema<any, any>, options);
					break;
				case 'tuple':
					next = coerceTuple(yupSchema as TupleSchema, options);
					break;
				default:
					next = withCoercion(yupSchema, options.coerce(yupSchema), options);
					break;
			}
		}

		result = wrapConditions(next, options);
	}

	options.cache.set(schema, result);
	options.cache.set(result, result);

	return result as Schema;
}

/**
 * Creates coercion functions with custom configuration.
 * Use `coerceFormValue` and `coerceStructure` directly for the default behavior.
 *
 * **Example:**
 *
 * ```tsx
 * const { coerceFormValue } = configureCoercion({
 *   stripEmptyString: (value) => {
 *     const trimmed = value.trim();
 *     return trimmed === '' ? undefined : trimmed;
 *   },
 * });
 * ```
 */
export function configureCoercion(config?: {
	/**
	 * Validation only: determines what string values are "empty" → undefined.
	 * Receives a raw string and returns the string (possibly transformed) or
	 * `undefined` to indicate empty. Empty files are always stripped at the
	 * system level.
	 *
	 * @default (value) => value === '' ? undefined : value
	 */
	stripEmptyString?: (value: string) => string | undefined;

	/**
	 * Type-specific string → typed value conversion functions.
	 * Shared between validation and structural modes. The system handles
	 * non-string passthrough and per-mode empty handling.
	 *
	 * Defaults: number via `Number()`, boolean checks `'on'`, date via
	 * `new Date()`.
	 */
	type?: {
		number?: (text: string) => number;
		boolean?: (text: string) => boolean;
		date?: (text: string) => Date;
	};

	/**
	 * Per-schema escape hatch. Return a coercion function to override
	 * the default for a specific schema, or `null` to use the default.
	 * The coercion function receives the raw form value (string, File,
	 * array, etc.) and neither `stripEmptyString` nor `coerceString`
	 * is applied automatically. Inner schemas of a customized object or list
	 * are left as they are.
	 */
	customize?: (schema: AnySchema) => ((value: unknown) => unknown) | null;
}) {
	const stripEmptyString: (value: string) => string | undefined =
		config?.stripEmptyString ?? ((value) => (value === '' ? undefined : value));
	const convertNumber = config?.type?.number ?? defaultConvertNumber;
	const convertBoolean = config?.type?.boolean ?? defaultConvertBoolean;
	const convertDate = config?.type?.date ?? defaultConvertDate;
	const stripEmptyValue: CoercionFunction = (value) =>
		coerceFile(coerceString(value, stripEmptyString));
	const validationMap: Record<string, CoercionFunction> = {
		number: createValidationCoercion(stripEmptyString, convertNumber),
		boolean: createValidationCoercion(stripEmptyString, convertBoolean),
		date: createValidationCoercion(stripEmptyString, convertDate),
	};
	const structuralMap: Record<string, CoercionFunction> = {
		number: createStructuralCoercion(convertNumber, () => NaN),
		boolean: createStructuralCoercion(convertBoolean, () => false),
		date: createStructuralCoercion(convertDate, () => new Date('')),
	};
	const customize = config?.customize
		? (schema: AnySchema) => config.customize?.(schema) ?? null
		: undefined;
	const validationOptions: EnableTypeCoercionOptions = {
		cache: new WeakMap(),
		conditions: new WeakSet(),
		coerce: (schema) => {
			const coerce = validationMap[schema.type];

			// Other types, e.g. `string()` or `mixed()` for files, only have empty
			// values stripped
			return coerce ? (value) => coerce(coerceFile(value)) : stripEmptyValue;
		},
		coerceList: createListCoercion(stripEmptyValue),
		customize,
		structural: false,
	};
	const structuralOptions: EnableTypeCoercionOptions = {
		cache: new WeakMap(),
		conditions: new WeakSet(),
		coerce: (schema) => structuralMap[schema.type],
		coerceList: createListCoercion(),
		customize,
		structural: true,
	};

	return {
		/**
		 * Enhances a schema to coerce form values and strip empty values before validation.
		 * This configured helper uses the options passed to `configureCoercion`.
		 *
		 * Results are cached per schema, so this can be called inline.
		 *
		 * **Example:**
		 *
		 * ```tsx
		 * const schema = coerceFormValue(yup.object({
		 *   age: yup.number(),
		 *   subscribe: yup.boolean().required(),
		 * }));
		 *
		 * schema.validateSync({ age: '', subscribe: 'on' });
		 * // { age: undefined, subscribe: true }
		 * ```
		 */
		coerceFormValue<Schema extends YupSchema>(schema: Schema): Schema {
			return enableTypeCoercion(schema, validationOptions);
		},
		/**
		 * Enhances a schema to coerce form values without running validation.
		 * This configured helper uses the type conversions passed to `configureCoercion`.
		 *
		 * Results are cached per schema, so this can be called inline.
		 *
		 * **Example:**
		 *
		 * ```tsx
		 * const schema = coerceStructure(yup.object({
		 *   age: yup.number().min(10),
		 * }));
		 *
		 * schema.validateSync({ age: '3' });
		 * // { age: 3 }
		 * ```
		 */
		coerceStructure<Schema extends YupSchema>(schema: Schema): Schema {
			return enableTypeCoercion(schema, structuralOptions);
		},
	};
}

const defaultCoercion = configureCoercion();

export const coerceFormValue = defaultCoercion.coerceFormValue;

export const coerceStructure = defaultCoercion.coerceStructure;
