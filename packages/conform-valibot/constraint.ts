import type { Constraint } from '@conform-to/dom';
import { getPaths, formatPaths, getRelativePath } from '@conform-to/dom';
import { serializeHtmlPattern } from '@conform-to/dom/future';
import type { GenericSchema, GenericSchemaAsync } from 'valibot';

const keys: Array<keyof Constraint> = [
	'required',
	'minLength',
	'maxLength',
	'min',
	'max',
	'step',
	'multiple',
	'pattern',
	'accept',
];

export function getValibotConstraint<
	T extends GenericSchema | GenericSchemaAsync,
>(schema: T): Record<string, Constraint> {
	const processingPaths = new Map<T, string>();
	const aliases: Array<{
		from: Array<string | number>;
		to: Array<string | number>;
	}> = [];
	const result: Record<string, Constraint> = {};
	const cache: Record<string, Constraint | undefined> = {};

	function updateConstraint(
		schema: T,
		data: Record<string, Constraint>,
		name = '',
	): void {
		const processingPath = processingPaths.get(schema);

		if (typeof processingPath !== 'undefined') {
			aliases.push({
				from: getPaths(name),
				to: getPaths(processingPath),
			});
			return;
		}

		processingPaths.set(schema, name);

		// Handle lazy before creating the data entry — lazy is transparent,
		// it delegates to the inner schema which creates the entry instead.
		if (schema.type === 'lazy') {
			// @ts-expect-error
			const inner = schema.getter(undefined);
			updateConstraint(inner, data, name);
			processingPaths.delete(schema);
			return;
		}

		const constraint = name !== '' ? (data[name] ??= { required: true }) : {};

		if (
			schema.type === 'object' ||
			schema.type === 'object_with_rest' ||
			schema.type === 'strict_object' ||
			schema.type === 'loose_object'
		) {
			// @ts-expect-error
			for (const key in schema.entries) {
				updateConstraint(
					// @ts-expect-error
					schema.entries[key],
					data,
					name !== '' ? `${name}.${key}` : key,
				);
			}
		} else if (schema.type === 'intersect') {
			// @ts-expect-error
			for (const option of schema.options) {
				const result: Record<string, Constraint> = {};
				updateConstraint(option, result, name);

				Object.assign(data, result);
			}
		} else if (schema.type === 'union' || schema.type === 'variant') {
			Object.assign(
				data,
				// @ts-expect-error
				schema.options
					// @ts-expect-error
					.map((option) => {
						const result: Record<string, Constraint> = {};

						updateConstraint(option, result, name);

						return result;
					})
					// @ts-expect-error
					.reduce((prev, next) => {
						const list = new Set([...Object.keys(prev), ...Object.keys(next)]);
						const result: Record<string, Constraint> = {};

						for (const name of list) {
							const prevConstraint = prev[name];
							const nextConstraint = next[name];

							if (prevConstraint && nextConstraint) {
								const constraint: Constraint = {};

								result[name] = constraint;

								for (const key of keys) {
									if (
										typeof prevConstraint[key] !== 'undefined' &&
										typeof nextConstraint[key] !== 'undefined' &&
										prevConstraint[key] === nextConstraint[key]
									) {
										constraint[key] = prevConstraint[key];
									}
								}
							} else {
								result[name] = {
									...prevConstraint,
									...nextConstraint,
									required: false,
								};
							}
						}

						return result;
					}),
			);
		} else if (name === '') {
			// All the cases below are not allowed on root
			throw new Error('Unsupported schema');
		} else if (schema.type === 'array') {
			constraint.multiple = true;
			// @ts-expect-error
			updateConstraint(schema.item, data, `${name}[]`);
		} else if (schema.type === 'string') {
			// @ts-expect-error
			const minLength = schema.pipe?.find(
				// @ts-expect-error
				(v) => 'type' in v && v.type === 'min_length',
			);
			if (minLength && 'requirement' in minLength) {
				constraint.minLength = minLength.requirement as number;
			}
			// @ts-expect-error
			const maxLength = schema.pipe?.find(
				// @ts-expect-error
				(v) => 'type' in v && v.type === 'max_length',
			);
			if (maxLength && 'requirement' in maxLength) {
				constraint.maxLength = maxLength.requirement as number;
			}
			// @ts-expect-error
			const regexValidators = schema.pipe?.filter(
				// @ts-expect-error
				(v) => 'type' in v && v.type === 'regex',
			);
			if (regexValidators?.length) {
				const pattern = serializeHtmlPattern(
					regexValidators.map(
						// @ts-expect-error
						(v) => v.requirement,
					),
				);
				if (pattern) {
					constraint.pattern = pattern;
				}
			}
		} else if (
			schema.type === 'optional' ||
			schema.type === 'nullish' ||
			schema.type === 'undefinedable' ||
			schema.type === 'exact_optional'
		) {
			// @ts-expect-error
			updateConstraint(schema.wrapped, data, name);
			// Set last, as the outer wrapper decides if the field is required
			data[name] = { ...data[name], required: false };
		} else if (schema.type === 'nullable' || schema.type === 'non_nullable') {
			// @ts-expect-error
			updateConstraint(schema.wrapped, data, name);
		} else if (
			schema.type === 'non_optional' ||
			schema.type === 'non_nullish'
		) {
			// @ts-expect-error
			updateConstraint(schema.wrapped, data, name);
			// Set last, as the outer wrapper decides if the field is required
			data[name] = { ...data[name], required: true };
		} else if (schema.type === 'number' || schema.type === 'bigint') {
			// @ts-expect-error
			const minValue = schema.pipe?.find(
				// @ts-expect-error
				(v) => 'type' in v && v.type === 'min_value',
			);
			if (minValue && 'requirement' in minValue) {
				constraint.min = minValue.requirement as number;
			}
			// @ts-expect-error
			const maxValue = schema.pipe?.find(
				// @ts-expect-error
				(v) => 'type' in v && v.type === 'max_value',
			);
			if (maxValue && 'requirement' in maxValue) {
				constraint.max = maxValue.requirement as number;
			}
		} else if (schema.type === 'enum') {
			// @ts-expect-error
			constraint.pattern = schema.options
				.map((option: string | number) =>
					// To escape unsafe characters on regex
					String(option)
						.replace(/[|\\{}()[\]^$+*?.]/g, '\\$&')
						.replace(/-/g, '\\x2d'),
				)
				.join('|');
		} else if (schema.type === 'tuple' || schema.type === 'tuple_with_rest') {
			// @ts-expect-error
			for (let i = 0; i < schema.items.length; i++) {
				// @ts-expect-error
				updateConstraint(schema.items[i], data, `${name}[${i}]`);
			}
		} else if (schema.type === 'file' || schema.type === 'blob') {
			// @ts-expect-error
			const mimeTypeValidation = schema.pipe?.find(
				// @ts-expect-error
				(v) => 'type' in v && v.type === 'mime_type',
			);
			if (mimeTypeValidation && 'requirement' in mimeTypeValidation) {
				const requirement = mimeTypeValidation.requirement as string[];
				constraint.accept = requirement.join();
			}
		}

		processingPaths.delete(schema);
	}

	function resolve(
		nameOrSegments: string | Array<string | number>,
	): Constraint | undefined {
		const name =
			typeof nameOrSegments === 'string'
				? nameOrSegments
				: formatPaths(nameOrSegments);

		if (name in result) {
			return result[name];
		}

		const segments =
			typeof nameOrSegments === 'string'
				? getPaths(nameOrSegments)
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

	updateConstraint(schema, result);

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
