import {
	type ValidationAttributes,
	formatPath,
	getRelativePath,
	parsePath,
	serializeHtmlPattern,
} from '@conform-to/dom/future';
import {
	type AnySchema,
	type ArraySchema,
	type ISchema,
	type Lazy,
	type ObjectSchema,
	type TupleSchema,
	isSchema as isYupSchema,
} from 'yup';
import { getEmptyList } from './coercion';

/**
 * Escapes a value so it can be used as one alternative in an HTML `pattern`.
 */
function escapePattern(value: string): string {
	return value.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&').replace(/-/g, '\\x2d');
}

/**
 * Lists the tests added to a schema. `describe()` keeps only the first test of
 * each name, so it would drop all but one `matches()`.
 */
function getTests(schema: AnySchema) {
	return schema.tests.map((test) => ({
		name: test.OPTIONS?.name,
		params: test.OPTIONS?.params,
	}));
}

function getStringConstraint(
	schema: AnySchema,
	constraint: ValidationAttributes,
): void {
	const patterns: RegExp[] = [];

	for (const test of getTests(schema)) {
		switch (test.name) {
			case 'min':
				if (typeof test.params?.min === 'number') {
					constraint.minLength = test.params.min;
				}
				break;
			case 'max':
				if (typeof test.params?.max === 'number') {
					constraint.maxLength = test.params.max;
				}
				break;
			case 'length':
				if (typeof test.params?.length === 'number') {
					constraint.minLength = test.params.length;
					constraint.maxLength = test.params.length;
				}
				break;
			case 'matches':
				if (test.params?.regex instanceof RegExp) {
					patterns.push(test.params.regex);
				}
				break;
		}
	}

	const pattern =
		patterns.length > 0
			? serializeHtmlPattern(patterns)
			: getOneOfPattern(schema.describe().oneOf);

	if (pattern) {
		constraint.pattern = pattern;
	}
}

function getOneOfPattern(values: unknown[]): string | undefined {
	const options: Array<string | number> = [];

	for (const value of values) {
		if (typeof value === 'string' || typeof value === 'number') {
			options.push(value);
		} else if (value != null) {
			// e.g. a reference to another field, which allows more values
			return undefined;
		}
	}

	if (options.length === 0) {
		return undefined;
	}

	return options.map((option) => escapePattern(String(option))).join('|');
}

function getRangeConstraint(
	schema: AnySchema,
	constraint: ValidationAttributes,
): void {
	for (const test of getTests(schema)) {
		if (test.name !== 'min' && test.name !== 'max') {
			continue;
		}

		const limit = test.params?.[test.name];

		if (typeof limit === 'number' || typeof limit === 'string') {
			constraint[test.name] = limit;
		} else if (limit instanceof Date) {
			constraint[test.name] = limit.toISOString();
		}
	}
}

/**
 * A field is required if it must be defined and has no default to fall back on.
 * The empty list a coerced list falls back to doesn't count as a default.
 */
function isRequired(schema: AnySchema): boolean {
	if (schema.spec.optional) {
		return false;
	}

	return (
		schema.spec.default === undefined || schema.spec.default === getEmptyList
	);
}

function getYupConstraints(
	schema: ISchema<any, any>,
): Record<string, ValidationAttributes> {
	const processingPaths = new Map<unknown, string>();
	const aliases: Array<{
		from: Array<string | number>;
		to: Array<string | number>;
	}> = [];
	const result: Record<string, ValidationAttributes> = {};
	const cache: Record<string, ValidationAttributes | undefined> = {};

	function updateConstraint(schema: ISchema<any, any>, name: string): void {
		const processingPath = processingPaths.get(schema);

		// A recursive schema points back to a path that is still being processed
		if (typeof processingPath !== 'undefined') {
			aliases.push({
				from: parsePath(name),
				to: parsePath(processingPath),
			});
			return;
		}

		processingPaths.set(schema, name);

		if ((schema as Lazy<unknown>).type === 'lazy') {
			// Lazy schemas are resolved once without a value, like valibot and zod
			// read their lazy getters
			updateConstraint(schema.resolve({}), name);
		} else {
			const yupSchema = schema as AnySchema;

			if (yupSchema.type === 'object') {
				const { fields } = yupSchema as ObjectSchema<any>;

				for (const [key, field] of Object.entries(fields)) {
					if (isYupSchema(field)) {
						updateConstraint(field, name ? `${name}.${key}` : key);
					}
				}
			}

			// Only fields have constraints; the root object is the form itself
			if (name !== '') {
				const constraint = (result[name] ??= {});

				constraint.required = isRequired(yupSchema);

				switch (yupSchema.type) {
					case 'array': {
						const { innerType } = yupSchema as ArraySchema<any, any>;

						constraint.multiple = true;

						if (innerType) {
							updateConstraint(innerType, `${name}[]`);
						}
						break;
					}
					case 'tuple': {
						const types = (yupSchema as TupleSchema).spec.types as ISchema<
							any,
							any
						>[];

						types.forEach((type, index) => {
							updateConstraint(type, `${name}[${index}]`);
						});
						break;
					}
					case 'string':
						getStringConstraint(yupSchema, constraint);
						break;
					case 'number':
					case 'date':
						getRangeConstraint(yupSchema, constraint);
						break;
					case 'mixed': {
						const pattern = getOneOfPattern(yupSchema.describe().oneOf);

						if (pattern) {
							constraint.pattern = pattern;
						}
						break;
					}
				}
			}
		}

		processingPaths.delete(schema);
	}

	function resolve(
		nameOrSegments: string | Array<string | number>,
	): ValidationAttributes | undefined {
		const name =
			typeof nameOrSegments === 'string'
				? nameOrSegments
				: formatPath(nameOrSegments);

		if (name in result) {
			return result[name];
		}

		const segments =
			typeof nameOrSegments === 'string'
				? parsePath(nameOrSegments)
				: nameOrSegments;

		// Alias collapse (before index normalization so tuple indices match)
		for (const alias of aliases) {
			const tail = getRelativePath(segments, alias.from);

			if (tail !== null && tail.length > 0) {
				return resolve([...alias.to, ...tail]);
			}
		}

		for (let i = segments.length - 1; i >= 0; i--) {
			if (typeof segments[i] === 'number') {
				segments[i] = '';
				return resolve(segments);
			}
		}
	}

	updateConstraint(schema, '');

	return new Proxy(result, {
		get(target, name, receiver) {
			if (typeof name !== 'string') {
				return Reflect.get(target, name, receiver);
			}

			if (name in cache) {
				return cache[name];
			}

			return (cache[name] = resolve(name));
		},
	});
}

/**
 * Type guard to check if a value is a Yup schema.
 */
export function isSchema(schema: unknown): schema is ISchema<any, any> {
	// Yup marks its schemas itself; `~standard` is only available from Yup 1.7
	return Boolean(isYupSchema(schema));
}

/**
 * Extracts HTML validation attributes from a Yup schema.
 */
export function getConstraints(
	schema: unknown,
): Record<string, ValidationAttributes> | undefined {
	if (!isSchema(schema)) {
		return undefined;
	}

	return getYupConstraints(schema);
}
