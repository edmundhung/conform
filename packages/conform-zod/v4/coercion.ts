import type {
	$ZodDiscriminatedUnionDef,
	$ZodObjectDef,
	$ZodType,
	$ZodTypes,
	input,
	output,
} from 'zod/v4/core';
import { lazy, optional, pipe, transform } from 'zod/v4';
import type { ZodType } from 'zod/v4';

type CoercionFunction = (value: unknown) => unknown;

type CoercionKey = 'string' | 'file' | 'number' | 'boolean' | 'date' | 'bigint';

type CoerceTypeOptions = {
	/** Map of original schema to its coerced version. Prevents re-processing and infinite recursion from z.lazy(). */
	resolved: Map<$ZodType, $ZodType>;
	/** Schemas currently being resolved. Detects re-entrant calls from getter-based recursive schemas. */
	resolving: Set<$ZodType>;
	/** Returns a coercion function for the given schema type, or null to skip. */
	coerce: (type: $ZodType) => CoercionFunction | null;
	/** Used instead of `coerce` to match a discriminator, if `coerce` hides failures behind fallback values. */
	convertText?: (type: $ZodType) => CoercionFunction | null;
	/** Strip function for optional/nonoptional/array. `undefined` = no stripping. */
	stripEmptyValue?: CoercionFunction;
	/** Whether to replace the original schema with a type check for non-constrained leaves. */
	skipValidation?: boolean;
	/** Whether to skip default/prefault wrappers (recurse into inner). */
	skipDefaults?: boolean;
	/** Whether to skip transforms in pipe (only process `def.in`). */
	skipTransforms?: boolean;
};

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

function defaultConvertBigInt(text: string): bigint {
	if (text.trim() === '') {
		throw new Error('Empty bigint');
	}

	return BigInt(text);
}

function coerceString(value: unknown, fn: (text: string) => unknown): unknown {
	if (typeof value !== 'string') {
		return value;
	}

	return fn(value);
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
 * On error returns the sentinel (e.g. NaN, false) so typeCheckTransform accepts it.
 */
function createStructuralCoercion(
	convert: (text: string) => unknown,
	emptySentinel: unknown,
): CoercionFunction {
	return (value) =>
		coerceString(value, (text) => {
			try {
				return convert(text);
			} catch {
				return emptySentinel;
			}
		});
}

function selectCoercion(
	type: $ZodType,
	defaultCoercion: Partial<Record<CoercionKey, CoercionFunction>>,
): CoercionFunction | undefined {
	const def = type._zod.def;

	if (
		def.type === 'string' ||
		def.type === 'enum' // || def.type === 'nativeEnum'
	) {
		return defaultCoercion.string;
	} else if (def.type === 'literal') {
		if (!('values' in def)) {
			return defaultCoercion.string;
		}

		const literalValue = [...(def.values as Set<unknown>)][0];
		if (typeof literalValue === 'number') {
			return defaultCoercion.number;
		}
		if (typeof literalValue === 'boolean') {
			return defaultCoercion.boolean;
		}
		if (typeof literalValue === 'bigint') {
			return defaultCoercion.bigint;
		}
		return defaultCoercion.string;
	} else if (def.type === 'file') {
		return defaultCoercion.file;
	} else if (def.type === 'number') {
		return defaultCoercion.number;
	} else if (def.type === 'boolean') {
		return defaultCoercion.boolean;
	} else if (def.type === 'date') {
		return defaultCoercion.date;
	} else if (def.type === 'bigint') {
		return defaultCoercion.bigint;
	}
}

/**
 * Constrained types (enum, literal) should still be validated in structural
 * mode because their values come from constrained UI (select, radio, hidden
 * input) and an invalid value indicates a developer error.
 */
function isConstrainedType(type: $ZodType): boolean {
	const def = type._zod.def;
	return def.type === 'enum' || def.type === 'literal';
}

/**
 * Accepts sentinel values like NaN and Invalid Date since
 * `typeof NaN === 'number'` and `Invalid Date instanceof Date`.
 */
function getTypeCheckTarget(type: $ZodType): $ZodType {
	switch (type._zod.def.type) {
		case 'string':
		case 'number':
		case 'boolean':
		case 'date':
		case 'bigint':
			return typeCheckTransform(type._zod.def.type);
		default:
			return type;
	}
}

function typeCheckTransform(defType: string): $ZodType {
	const check =
		defType === 'date'
			? (value: unknown): value is Date => value instanceof Date
			: (value: unknown) => typeof value === defType;

	return transform((value: unknown, ctx) => {
		if (!check(value)) {
			ctx!.issues.push({
				input: value,
				code: 'invalid_type' as const,
				expected: defType as 'number',
				received: typeof value as 'boolean',
				message: `Invalid input: expected ${defType}, received ${typeof value}`,
			});
		}
		return value;
	});
}

function pipeWithOptionality(
	coercion: CoercionFunction,
	target: $ZodType,
): $ZodType {
	const schema = pipe(transform(coercion), target) as $ZodType;

	if (target._zod.optin) {
		(schema as $ZodTypes)._zod.optin = target._zod.optin;
	}

	if (target._zod.optout) {
		(schema as $ZodTypes)._zod.optout = target._zod.optout;
	}

	return schema;
}

function materializesMissingValue(type: $ZodType): boolean {
	const def = type._zod.def;

	if (
		def.type === 'optional' ||
		def.type === 'nonoptional' ||
		def.type === 'default' ||
		def.type === 'prefault' ||
		def.type === 'catch' ||
		def.type === 'nullable' ||
		def.type === 'readonly'
	) {
		return materializesMissingValue(
			(def as unknown as { innerType: $ZodType }).innerType,
		);
	}

	if (def.type === 'pipe') {
		const pipeDef = def as unknown as { in: $ZodType; out: $ZodType };

		if (pipeDef.in._zod.def.type === 'transform') {
			return materializesMissingValue(pipeDef.out);
		}

		return materializesMissingValue(pipeDef.in);
	}

	return def.type === 'array' || def.type === 'object';
}

function withOptionalInput(type: $ZodType): $ZodType {
	const schema = Object.create(Object.getPrototypeOf(type)) as $ZodType;
	const { _zod, ...descriptors } = Object.getOwnPropertyDescriptors(type);

	Object.defineProperties(schema, descriptors);
	Object.defineProperty(schema, '_zod', {
		value: Object.create(type._zod, {
			optin: {
				value: 'optional',
			},
		}),
	});

	return schema;
}

function coerceObjectShapeEntry(
	type: $ZodType,
	options: CoerceTypeOptions,
): $ZodType {
	const schema = coerceType(type, options);

	if (type._zod.optin !== 'optional' && materializesMissingValue(type)) {
		return withOptionalInput(schema);
	}

	return schema;
}

/**
 * Schemas inside a union, or a wrapper like `.optional()`
 */
function getInnerTypes(type: $ZodType): readonly $ZodType[] {
	const def = type._zod.def as {
		options?: readonly $ZodType[];
		innerType?: $ZodType;
		in?: $ZodType;
		getter?: () => $ZodType;
	};
	const innerType = def.innerType ?? def.in ?? def.getter?.();

	return def.options ?? (innerType ? [innerType] : []);
}

/**
 * Finds the coercions of the literals and enums of a field
 */
function findCoercions(
	type: $ZodType,
	coerce: (type: $ZodType) => CoercionFunction | null,
): CoercionFunction[] {
	const coercion = coerce(type);

	return coercion
		? [coercion]
		: getInnerTypes(type).flatMap((type) => findCoercions(type, coerce));
}

/**
 * Lists the values of a discriminator with its schema in the option they belong to.
 * Nested unions can repeat a value, with a different schema each time.
 */
function getDiscriminatorFields(
	type: $ZodType,
	discriminator: string,
): Array<[unknown, $ZodType]> {
	const { def, propValues } = (type as $ZodTypes)._zod;

	if (def.type !== 'object') {
		return getInnerTypes(type).flatMap((type) =>
			getDiscriminatorFields(type, discriminator),
		);
	}

	return Array.from(propValues?.[discriminator] ?? [], (value) => [
		value,
		def.shape[discriminator] as $ZodType,
	]);
}

/**
 * A customized coercion can throw on a value that is meant for another option
 */
function coercesTo(
	coercion: CoercionFunction,
	text: string,
	expected: unknown,
): boolean {
	try {
		return coercion(text) === expected;
	} catch {
		return false;
	}
}

/**
 * A discriminated union picks an option by the discriminator before the option
 * coerces its fields, so the discriminator has to be coerced first, e.g. `'1'` to `1`.
 */
function createDiscriminatorCoercion(
	discriminator: string,
	fields: Array<[unknown, $ZodType]>,
	coerce: (type: $ZodType) => CoercionFunction | null,
): { match: CoercionFunction; restore: CoercionFunction } {
	const coercions = fields.map(
		([value, field]) => [value, findCoercions(field, coerce)] as const,
	);
	const formValues = new WeakMap<object, unknown>();

	return {
		match(value) {
			if (typeof value === 'undefined') {
				// Defaults it to an empty object
				return {};
			}

			if (typeof value !== 'object' || value === null) {
				return value;
			}

			const text = (value as Record<string, unknown>)[discriminator];

			if (
				typeof text !== 'string' ||
				fields.some(([expected]) => expected === text)
			) {
				return value;
			}

			const match = coercions.find(([expected, coercions]) =>
				coercions.some((coercion) => coercesTo(coercion, text, expected)),
			);

			if (!match) {
				return value;
			}

			const result = { ...value, [discriminator]: match[0] };
			formValues.set(result, value);
			return result;
		},
		// The picked option coerces the discriminator itself, so it needs the form value
		restore(value) {
			return formValues.get(value as object) ?? value;
		},
	};
}

/**
 * Reconstruct the provided schema with additional preprocessing steps
 * that strip empty values and coerce strings to the correct type.
 */
function coerceType(type: $ZodType, options: CoerceTypeOptions): $ZodType {
	const result = options.resolved.get(type);

	if (result) {
		// Prevent infinite recursion from z.lazy()
		return result;
	}

	// Detect re-entrant calls caused by getter-based recursive schemas
	// (Zod v4's recommended pattern for recursive types).
	// Return a lazy wrapper to break the recursion; the inner call is
	// deferred to parse time, by which point the schema will be cached.
	if (options.resolving.has(type)) {
		return lazy(() => coerceType(type, options));
	}

	options.resolving.add(type);

	let schema: $ZodType = type;
	const zod = (type as unknown as $ZodTypes)._zod;
	const def = zod.def;
	const constr = zod.constr;

	const coercion = options.coerce(type);
	const target =
		options.skipValidation && !isConstrainedType(type)
			? getTypeCheckTarget(type)
			: type;

	if (coercion) {
		schema = pipeWithOptionality(coercion, target);
	} else if (target !== type) {
		schema = target;
	} else if (def.type === 'array') {
		const arrayDef = options.skipValidation
			? { ...def, checks: undefined }
			: def;

		schema = pipeWithOptionality(
			(value) => {
				if (Array.isArray(value)) {
					return value;
				}

				if (
					typeof value === 'undefined' ||
					(options.stripEmptyValue &&
						typeof options.stripEmptyValue(value) === 'undefined')
				) {
					return [];
				}

				return [value];
			},
			new constr({
				...arrayDef,
				element: coerceType(def.element, options),
			}) as $ZodType<unknown, []>,
		);
	} else if (def.type === 'object') {
		const objectDef = options.skipValidation
			? { ...def, catchall: undefined }
			: def;

		schema = pipeWithOptionality(
			(value) => {
				if (typeof value === 'undefined') {
					return {};
				}

				return value;
			},
			new constr({
				...objectDef,
				shape: Object.fromEntries(
					Object.entries(def.shape).map(([key, def]) => [
						key,
						coerceObjectShapeEntry(def, options),
					]),
				),
			}) as $ZodType<unknown, {}>,
		);
	} else if (def.type === 'optional' || def.type === 'nonoptional') {
		const innerType = coerceType(def.innerType, options);
		const wrapped = new constr({ ...def, innerType });

		schema = options.stripEmptyValue
			? pipeWithOptionality(options.stripEmptyValue, wrapped)
			: wrapped;
	} else if (def.type === 'default' || def.type === 'prefault') {
		if (options.skipDefaults) {
			schema = optional(coerceType(def.innerType, options));
		} else {
			const defaultValue = def.defaultValue;
			const innerType =
				defaultValue !== '' // Don't strip the empty string that IS the default
					? coerceType(def.innerType, options)
					: def.innerType;
			const wrapped = new constr({ ...def, innerType });

			schema = options.stripEmptyValue
				? pipeWithOptionality(options.stripEmptyValue, wrapped)
				: wrapped;
		}
	} else if (def.type === 'catch') {
		schema = new constr({
			...def,
			innerType: coerceType(def.innerType, options),
		});
	} else if (def.type === 'intersection') {
		schema = new constr({
			...def,
			left: coerceType(def.left, options),
			right: coerceType(def.right, options),
		});
		// The `type` of `discriminatedUnion` is defined as 'union', so it can be determined from the class name used.
	} else if (
		def.type === 'union' &&
		[...zod.traits][0]?.includes('DiscriminatedUnion')
	) {
		const { discriminator } = def as $ZodDiscriminatedUnionDef;
		const { match, restore } = createDiscriminatorCoercion(
			discriminator,
			getDiscriminatorFields(type, discriminator),
			options.convertText ?? options.coerce,
		);

		schema = pipe(
			transform(match),
			new constr({
				...def,
				options: def.options.map((item) => {
					const objectDef = item._zod.def as
						| $ZodObjectDef
						| $ZodDiscriminatedUnionDef;
					const setOriginalPropValues = (
						coerced: $ZodType<unknown, unknown>,
					) => {
						const object = pipeWithOptionality(restore, coerced);
						// The discriminate key is obtained from the defined Object.
						// If you regenerate the Object schema, the `propValues` property disappears. Therefore, set the one obtained from the original Object.
						// https://github.com/colinhacks/zod/blob/22ab436bc214d86d740e78f33ae6834d28ddc152/packages/zod/src/v4/core/schemas.ts#L1949-L1963
						object._zod.propValues = item._zod.propValues;
						// @ts-expect-error: The `disc` property was used up to version 3.25.34, but was changed to the `propValues` property from version 3.25.35 onwards.
						object._zod.disc = item._zod.disc;
						return object;
					};
					if (objectDef.type !== 'object') {
						return setOriginalPropValues(coerceType(item, options));
					}
					const innerDef = options.skipValidation
						? { ...objectDef, catchall: undefined }
						: objectDef;
					const object = new item._zod.constr({
						...innerDef,
						shape: Object.fromEntries(
							Object.entries(objectDef.shape).map(([key, def]) => [
								key,
								coerceObjectShapeEntry(def, options),
							]),
						),
					}) as $ZodType<unknown, {}>;

					return setOriginalPropValues(object);
				}),
			}) as $ZodType<unknown, {}>,
		);
	} else if (def.type === 'union') {
		schema = new constr({
			...def,
			options: def.options.map((item: $ZodType) => coerceType(item, options)),
		});
	} else if (def.type === 'tuple') {
		schema = new constr({
			...def,
			items: def.items.map((item: $ZodType) => coerceType(item, options)),
			rest: def.rest && coerceType(def.rest, options),
		});
	} else if (def.type === 'nullable') {
		schema = new constr({
			...def,
			innerType: coerceType(def.innerType, options),
		});
	} else if (def.type === 'readonly') {
		schema = new constr({
			...def,
			innerType: coerceType(def.innerType, options),
		});
	} else if (def.type === 'pipe') {
		if (options.skipTransforms) {
			schema = coerceType(def.in, options);
		} else {
			schema = new constr({
				...def,
				in: coerceType(def.in, options),
				out: coerceType(def.out, options),
			});
		}
	} else if (def.type === 'lazy') {
		const inner = def.getter();
		schema = lazy(() => coerceType(inner, options));
	}

	options.resolving.delete(type);

	if (type !== schema) {
		options.resolved.set(type, schema);
	}

	return schema;
}

/**
 * Creates configured coercion functions for form value parsing.
 *
 * **Example:**
 *
 * ```tsx
 * import { configureCoercion } from '@conform-to/zod/v4/future';
 * import { z } from 'zod';
 *
 * const { coerceFormValue, coerceStructure } = configureCoercion({
 *   // Trim whitespace and treat whitespace-only as empty
 *   stripEmptyString: (value) => {
 *     const trimmed = value.trim();
 *     return trimmed === '' ? undefined : trimmed;
 *   },
 *   type: {
 *     // Custom number parsing: strip commas
 *     number: (text) => Number(text.replace(/,/g, '')),
 *   },
 * });
 *
 * const schema = z.object({ age: z.number(), name: z.string() });
 * const validationSchema = coerceFormValue(schema);
 * const structuralSchema = coerceStructure(schema);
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
	 * `new Date()`, bigint via `BigInt()` (not overridable here, use
	 * `customize` instead).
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
	 * is applied automatically.
	 */
	customize?: (type: $ZodType) => ((value: unknown) => unknown) | null;
}) {
	const stripEmptyString: (value: string) => string | undefined =
		config?.stripEmptyString ?? ((value) => (value === '' ? undefined : value));
	const convertNumber = config?.type?.number ?? defaultConvertNumber;
	const convertBoolean = config?.type?.boolean ?? defaultConvertBoolean;
	const convertDate = config?.type?.date ?? defaultConvertDate;
	const validationMap: Record<CoercionKey, CoercionFunction> = {
		string: (value) => coerceString(value, stripEmptyString),
		file: coerceFile,
		number: createValidationCoercion(stripEmptyString, convertNumber),
		boolean: createValidationCoercion(stripEmptyString, convertBoolean),
		date: createValidationCoercion(stripEmptyString, convertDate),
		bigint: createValidationCoercion(stripEmptyString, defaultConvertBigInt),
	};
	const structuralMap: Partial<Record<CoercionKey, CoercionFunction>> = {
		number: createStructuralCoercion(convertNumber, NaN),
		boolean: createStructuralCoercion(convertBoolean, false),
		date: createStructuralCoercion(convertDate, new Date('')),
		bigint: createStructuralCoercion(defaultConvertBigInt, 0n),
	};
	// Same as above, but without fallback values, which would match `false` or `0n`
	const discriminatorMap: Partial<Record<CoercionKey, CoercionFunction>> = {
		number: createValidationCoercion((text) => text, convertNumber),
		boolean: createValidationCoercion((text) => text, convertBoolean),
		bigint: createValidationCoercion((text) => text, defaultConvertBigInt),
	};

	const coerce = (
		type: $ZodType,
		coercionMap: Partial<Record<CoercionKey, CoercionFunction>>,
	): CoercionFunction | null => {
		if (config?.customize) {
			const customFn = config.customize(type);

			if (customFn !== null) {
				return customFn;
			}
		}

		return selectCoercion(type, coercionMap) ?? null;
	};

	const validationCache = new WeakMap<$ZodType, $ZodType>();
	const structureCache = new WeakMap<$ZodType, $ZodType>();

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
		 * const schema = coerceFormValue(z.object({
		 *   age: z.number().optional(),
		 *   subscribe: z.boolean(),
		 * }));
		 *
		 * schema.parse({ age: '', subscribe: 'on' });
		 * // { age: undefined, subscribe: true }
		 * ```
		 */
		coerceFormValue<Schema extends $ZodType>(
			type: Schema,
		): ZodType<output<Schema>, input<Schema>> {
			let result = validationCache.get(type);

			if (!result) {
				result = coerceType(type, {
					resolved: new Map(),
					resolving: new Set(),
					stripEmptyValue(value) {
						return coerceFile(coerceString(value, stripEmptyString));
					},
					coerce(type) {
						return coerce(type, validationMap);
					},
				});
				validationCache.set(type, result);
			}

			return result as ZodType<output<Schema>, input<Schema>>;
		},

		/**
		 * Enhances a schema to coerce form values without running validation.
		 * This configured helper is useful for reading current form values as typed data.
		 *
		 * It skips validation, defaults, transforms, and refinements, and does not strip
		 * empty strings to `undefined`.
		 *
		 * For number, boolean, date, and bigint schemas, empty strings and other failed
		 * string coercions still become fallback values:
		 *
		 * - `z.number()` -> `NaN`
		 * - `z.boolean()` -> `false`
		 * - `z.date()` -> `Invalid Date`
		 * - `z.bigint()` -> `0n`
		 *
		 * Results are cached per schema, so this can be called inline.
		 *
		 * **Example:**
		 *
		 * ```tsx
		 * const schema = coerceStructure(z.object({
		 *   age: z.number().min(10),
		 * }));
		 *
		 * schema.parse({ age: '3' });
		 * // { age: 3 }
		 * ```
		 */
		coerceStructure<Schema extends $ZodType>(
			type: Schema,
		): ZodType<input<Schema>, input<Schema>> {
			let result = structureCache.get(type);

			if (!result) {
				result = coerceType(type, {
					resolved: new Map(),
					resolving: new Set(),
					coerce(type) {
						return coerce(type, structuralMap);
					},
					convertText(type) {
						return coerce(type, discriminatorMap);
					},
					skipValidation: true,
					skipDefaults: true,
					skipTransforms: true,
				});
				structureCache.set(type, result);
			}

			return result as ZodType<input<Schema>, input<Schema>>;
		},
	};
}

export const { coerceFormValue, coerceStructure } = configureCoercion();
