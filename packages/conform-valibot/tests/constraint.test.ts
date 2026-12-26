import {
	type GenericSchema,
	array,
	bigint,
	boolean,
	check,
	date,
	enum_,
	exactOptional,
	file,
	instance,
	intersect,
	lazy,
	literal,
	looseObject,
	maxLength,
	maxValue,
	mimeType,
	minLength,
	minValue,
	nonNullable,
	nonNullish,
	nonOptional,
	nullable,
	nullish,
	number,
	object,
	objectWithRest,
	optional,
	pipe,
	regex,
	strictObject,
	string,
	tuple,
	tupleWithRest,
	undefinedable,
	union,
	variant,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { getValibotConstraint } from '../constraint';

enum TestEnum {
	a = 'a',
	b = 'b',
	c = 'c',
}

describe('constraint', () => {
	test('getValibotConstraint', () => {
		const baseSchema = {
			text: pipe(
				string('required'),
				minLength(10, 'min'),
				maxLength(100, 'max'),
				check(() => false, 'refine'),
			),
			number: pipe(
				number('required'),
				minValue(1, 'min'),
				maxValue(10, 'max'),
				check((v) => v % 2 === 0, 'step'),
			),
			bigint: pipe(
				bigint('required'),
				minValue(BigInt(1), 'min'),
				maxValue(BigInt(10), 'max'),
			),
			timestamp: optional(
				pipe(date(), minValue(new Date(1), 'min'), maxValue(new Date(), 'max')),
				new Date(),
			),
			flag: optional(boolean()),
			exactOptionalFlag: exactOptional(boolean()),
			options: pipe(array(enum_(TestEnum)), minLength(3, 'min')),
			nested: pipe(
				object({
					key: pipe(
						string(),
						check(() => false, 'refine'),
					),
				}),
				check(() => false, 'refine'),
			),
			list: pipe(
				array(
					object({
						key: pipe(
							string('required'),
							check(() => false, 'refine'),
						),
					}),
				),
				maxLength(0, 'max'),
			),
			files: pipe(
				array(instance(Date, 'Invalid file')),
				minLength(1, 'required'),
			),
			filesValid: pipe(
				array(pipe(file('Invalid file'), mimeType(['image/*', 'video/*']))),
				minLength(1, 'required'),
			),
			tuple: tuple([
				pipe(string(), minLength(3, 'min')),
				optional(pipe(number(), maxValue(100, 'max'))),
			]),
			tupleWithRest: tupleWithRest(
				[
					pipe(string(), minLength(3, 'min')),
					optional(pipe(number(), maxValue(100, 'max'))),
				],
				optional(pipe(number(), maxValue(100, 'max'))),
			),
			nullishString: nullish(string()),
		};
		const objectSchema = pipe(
			object(baseSchema),
			check(() => false, 'refine'),
		);
		const constraint = {
			text: {
				required: true,
				minLength: 10,
				maxLength: 100,
			},
			number: {
				required: true,
				min: 1,
				max: 10,
			},
			bigint: {
				required: true,
				min: 1n,
				max: 10n,
			},
			timestamp: {
				required: false,
			},
			flag: {
				required: false,
			},
			exactOptionalFlag: {
				required: false,
			},
			options: {
				required: true,
				multiple: true,
			},
			'options[]': {
				required: true,
				pattern: 'a|b|c',
			},
			files: {
				required: true,
				multiple: true,
			},
			'files[]': {
				required: true,
			},
			filesValid: {
				required: true,
				multiple: true,
			},
			'filesValid[]': {
				required: true,
				accept: 'image/*,video/*',
			},
			nested: {
				required: true,
			},
			'nested.key': {
				required: true,
			},
			list: {
				required: true,
				multiple: true,
			},
			'list[]': {
				required: true,
			},
			'list[].key': {
				required: true,
			},
			tuple: {
				required: true,
			},
			tupleWithRest: {
				required: true,
			},
			'tuple[0]': {
				required: true,
				minLength: 3,
			},
			'tuple[1]': {
				required: false,
				max: 100,
			},
			'tupleWithRest[0]': {
				required: true,
				minLength: 3,
			},
			'tupleWithRest[1]': {
				required: false,
				max: 100,
			},
			nullishString: {
				required: false,
			},
		};

		expect(getValibotConstraint(objectSchema)).toEqual(constraint);

		// objectWtthRest is supported
		expect(
			getValibotConstraint(objectWithRest(baseSchema, optional(number()))),
		).toEqual(constraint);

		// strictObject is supported
		expect(getValibotConstraint(strictObject(baseSchema))).toEqual(constraint);

		// looseObject is supported
		expect(getValibotConstraint(looseObject(baseSchema))).toEqual(constraint);

		// Non-object schemas will throw an error
		expect(() => getValibotConstraint(string())).toThrow();
		expect(() => getValibotConstraint(array(string()))).toThrow();

		// Intersection is supported
		expect(
			getValibotConstraint(
				intersect([
					objectSchema,
					object({ text: optional(string()), something: string() }),
				]),
			),
		).toEqual({
			...constraint,
			text: { required: false },
			something: { required: true },
		});

		// Union is supported
		expect(
			getValibotConstraint(
				intersect([
					union([
						object({
							type: literal('a'),
							foo: pipe(string(), minLength(1, 'min')),
							baz: pipe(string(), minLength(1, 'min')),
						}),
						object({
							type: literal('b'),
							bar: pipe(string(), minLength(1, 'min')),
							baz: pipe(string(), minLength(1, 'min')),
						}),
					]),
					object({
						qux: pipe(string(), minLength(1, 'min')),
					}),
				]),
			),
		).toEqual({
			type: { required: true },
			foo: { required: false, minLength: 1 },
			bar: { required: false, minLength: 1 },
			baz: { required: true, minLength: 1 },
			qux: { required: true, minLength: 1 },
		});

		// Discriminated union is also supported
		expect(
			getValibotConstraint(
				intersect([
					variant('type', [
						object({
							type: literal('a'),
							foo: pipe(string(), minLength(1, 'min')),
							baz: pipe(string(), minLength(1, 'min')),
						}),
						object({
							type: literal('b'),
							bar: pipe(string(), minLength(1, 'min')),
							baz: pipe(string(), minLength(1, 'min')),
						}),
					]),
					object({
						qux: pipe(string(), minLength(1, 'min')),
					}),
				]),
			),
		).toEqual({
			type: { required: true },
			foo: { required: false, minLength: 1 },
			bar: { required: false, minLength: 1 },
			baz: { required: true, minLength: 1 },
			qux: { required: true, minLength: 1 },
		});
	});

	test('lazy() based recursive schema', () => {
		type Category = {
			name: string;
			subcategories: Category[];
		};

		const categorySchema: GenericSchema<Category> = object({
			name: string(),
			subcategories: array(lazy(() => categorySchema)),
		});

		const constraint = getValibotConstraint(categorySchema);

		// Static keys
		expect(constraint).toEqual({
			name: { required: true },
			subcategories: { required: true, multiple: true },
		});

		// Recursive alias collapse
		expect(constraint['subcategories[0].name']).toEqual({ required: true });
		expect(constraint['subcategories[0].subcategories']).toEqual({
			required: true,
			multiple: true,
		});
		expect(constraint['subcategories[0].subcategories[1].name']).toEqual({
			required: true,
		});
		expect(
			constraint['subcategories[0].subcategories[1].subcategories[2].name'],
		).toEqual({ required: true });
	});

	test('lazy() with variant (discriminated union)', () => {
		type Condition =
			| { type: 'filter' }
			| { type: 'group'; conditions: Condition[] };

		const conditionSchema: GenericSchema<Condition> = variant('type', [
			object({
				type: literal('filter'),
			}),
			object({
				type: literal('group'),
				conditions: array(lazy(() => conditionSchema)),
			}),
		]);

		const filterSchema = object({
			type: literal('group'),
			conditions: array(conditionSchema),
		});

		const constraint = getValibotConstraint(filterSchema);

		// Static keys — both variant options are traversed; recursion is
		// caught when lazy() re-encounters conditionSchema.
		// conditions[].conditions only exists in "group", so required: false.
		expect(constraint).toEqual({
			type: { required: true },
			conditions: { required: true, multiple: true },
			'conditions[]': { required: true },
			'conditions[].type': { required: true },
			'conditions[].conditions': { required: false, multiple: true },
		});

		// Index normalization
		expect(constraint['conditions[0].type']).toEqual({ required: true });
		expect(constraint['conditions[0].conditions']).toEqual({
			required: false,
			multiple: true,
		});

		// Recursive alias collapse
		expect(constraint['conditions[0].conditions[1].type']).toEqual({
			required: true,
		});
		expect(
			constraint['conditions[0].conditions[1].conditions[2].type'],
		).toEqual({ required: true });
	});

	test('wrapped schemas', () => {
		const text = pipe(string(), minLength(2));
		const schema = object({
			nullable: nullable(text),
			nested: nullable(object({ key: text })),
			undefinedable: undefinedable(text),
			nonOptional: nonOptional(optional(text)),
			nonNullish: nonNullish(nullish(text)),
			nonNullable: nonNullable(nullable(text)),
			nonNullableOptional: nonNullable(nullish(text)),
			optionalNonOptional: optional(nonOptional(optional(text))),
		});

		expect(getValibotConstraint(schema)).toEqual({
			nullable: { required: true, minLength: 2 },
			nested: { required: true },
			'nested.key': { required: true, minLength: 2 },
			undefinedable: { required: false, minLength: 2 },
			nonOptional: { required: true, minLength: 2 },
			nonNullish: { required: true, minLength: 2 },
			nonNullable: { required: true, minLength: 2 },
			nonNullableOptional: { required: false, minLength: 2 },
			optionalNonOptional: { required: false, minLength: 2 },
		});
	});

	test('regex patterns', () => {
		const schema = object({
			empty: string(),
			single: pipe(string(), regex(/^[A-Z]+$/)),
			multiple: pipe(
				string(),
				regex(/[A-Z]/, 'uppercase'),
				regex(/[0-9]/, 'digit'),
			),
		});

		expect(getValibotConstraint(schema)).toEqual({
			empty: {
				required: true,
			},
			single: {
				required: true,
				pattern: '^(?=.*(?:^[A-Z]+$)).*$',
			},
			multiple: {
				required: true,
				pattern: '^(?=.*(?:[A-Z]))(?=.*(?:[0-9])).*$',
			},
		});
	});

	test('enum patterns', () => {
		enum Color {
			Red = 'red',
			Green = 'green',
		}
		enum Priority {
			Low,
			High,
		}
		const schema = object({
			stringEnum: enum_(Color),
			numericEnum: enum_(Priority),
			escaped: enum_({ Range: 'a-b', Either: 'a|b' }),
		});

		expect(getValibotConstraint(schema)).toEqual({
			stringEnum: { required: true, pattern: 'red|green' },
			numericEnum: { required: true, pattern: '0|1' },
			escaped: { required: true, pattern: 'a\\x2db|a\\|b' },
		});
	});
});
