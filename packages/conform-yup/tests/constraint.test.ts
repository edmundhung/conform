import * as yup from 'yup';
import { describe, expect, test } from 'vitest';
import { coerceFormValue } from '../coercion';
import { getConstraints, isSchema } from '../schema';

describe('isSchema', () => {
	test('yup schemas', () => {
		expect(isSchema(yup.object({}))).toBe(true);
		expect(isSchema(yup.string())).toBe(true);
		expect(isSchema(yup.lazy(() => yup.string()))).toBe(true);
		expect(isSchema(coerceFormValue(yup.object({})))).toBe(true);
	});

	test('other values', () => {
		expect(isSchema(undefined)).toBe(false);
		expect(isSchema(null)).toBe(false);
		expect(isSchema({})).toBe(false);
		expect(isSchema(yup.ref('name'))).toBe(false);
		expect(
			isSchema({
				'~standard': { version: 1, vendor: 'zod', validate() {} },
			}),
		).toBe(false);
	});
});

describe('getConstraints', () => {
	test('returns undefined for non-yup values', () => {
		expect(getConstraints(undefined)).toBeUndefined();
		expect(getConstraints({})).toBeUndefined();
	});

	test('string', () => {
		expect(
			getConstraints(
				yup.object({
					required: yup.string().required(),
					optional: yup.string(),
					defined: yup.string().defined(),
					withDefault: yup.string().required().default('text'),
					length: yup.string().min(3).max(10).required(),
					exact: yup.string().length(5),
					pattern: yup.string().matches(/^[a-z]+$/),
					patterns: yup.string().matches(/[A-Z]/).matches(/[0-9]/),
					caseInsensitive: yup.string().matches(/abc/i),
					options: yup.string().oneOf(['a.b', 'c-d', 'e']),
					reference: yup.string().oneOf(['fixed', yup.ref('options')]),
				}),
			),
		).toEqual({
			required: { required: true },
			optional: { required: false },
			defined: { required: true },
			withDefault: { required: false },
			length: { required: true, minLength: 3, maxLength: 10 },
			exact: { required: false, minLength: 5, maxLength: 5 },
			pattern: { required: false, pattern: '^(?=.*(?:^[a-z]+$)).*$' },
			patterns: {
				required: false,
				pattern: '^(?=.*(?:[A-Z]))(?=.*(?:[0-9])).*$',
			},
			caseInsensitive: { required: false },
			options: { required: false, pattern: 'a\\.b|c\\x2dd|e' },
			reference: { required: false },
		});
	});

	test('number, date, boolean and mixed', () => {
		const min = new Date('2026-01-01');

		expect(
			getConstraints(
				yup.object({
					number: yup.number().min(1).max(10).required(),
					exclusive: yup.number().moreThan(1).lessThan(10),
					date: yup.date().min(min).max('2026-12-31'),
					boolean: yup.boolean().required(),
					file: yup.mixed<File>().required(),
					choice: yup.mixed().oneOf(['x', 'y']),
				}),
			),
		).toEqual({
			number: { required: true, min: 1, max: 10 },
			exclusive: { required: false },
			date: { required: false, min: min.toISOString(), max: '2026-12-31' },
			boolean: { required: true },
			file: { required: true },
			choice: { required: false, pattern: 'x|y' },
		});
	});

	test('object, array and tuple', () => {
		expect(
			getConstraints(
				yup.object({
					address: yup
						.object({
							city: yup.string().required(),
						})
						.required(),
					tags: yup.array(yup.string().min(2).required()).required(),
					files: yup.array(yup.mixed<File>()),
					items: yup.array(
						yup.object({
							title: yup.string().max(20).required(),
						}),
					),
					range: yup.tuple([yup.number().min(0).required(), yup.number()]),
				}),
			),
		).toEqual({
			address: { required: true },
			'address.city': { required: true },
			tags: { required: true, multiple: true },
			'tags[]': { required: true, minLength: 2 },
			files: { required: false, multiple: true },
			'files[]': { required: false },
			items: { required: false, multiple: true },
			'items[]': { required: false },
			'items[].title': { required: true, maxLength: 20 },
			range: { required: false },
			'range[0]': { required: true, min: 0 },
			'range[1]': { required: false },
		});
	});

	test('defaults', () => {
		expect(
			getConstraints(
				yup.object({
					tags: yup.array(yup.string()).required().default(['fallback']),
					address: yup
						.object({ city: yup.string().required() })
						.required()
						.default({ city: 'London' }),
				}),
			),
		).toEqual({
			tags: { required: false, multiple: true },
			'tags[]': { required: false },
			address: { required: false },
			'address.city': { required: true },
		});
	});

	test('index access', () => {
		const constraint = getConstraints(
			yup.object({
				items: yup.array(
					yup.object({
						title: yup.string().required(),
					}),
				),
			}),
		);

		expect(constraint?.['items[0].title']).toEqual({ required: true });
		expect(constraint?.['items[5].title']).toEqual({ required: true });
		expect(constraint?.['items[0].missing']).toBeUndefined();
	});

	test('when', () => {
		// Conditions are left out; the base schema decides the constraints
		expect(
			getConstraints(
				yup.object({
					paid: yup.boolean(),
					amount: yup
						.number()
						.min(1)
						.when('paid', ([paid], schema) =>
							paid === true ? schema.required() : schema,
						),
				}),
			),
		).toEqual({
			paid: { required: false },
			amount: { required: false, min: 1 },
		});
	});

	test('lazy', () => {
		type Tree = {
			value: number;
			children?: Tree[];
		};

		const treeSchema: yup.ObjectSchema<Tree> = yup.object({
			value: yup.number().min(1).required(),
			children: yup.array(yup.lazy(() => treeSchema)),
		});
		const constraint = getConstraints(treeSchema);

		expect(constraint?.['value']).toEqual({ required: true, min: 1 });
		expect(constraint?.['children']).toEqual({
			required: false,
			multiple: true,
		});
		expect(constraint?.['children[0].value']).toEqual({
			required: true,
			min: 1,
		});
		expect(constraint?.['children[0].children[1].value']).toEqual({
			required: true,
			min: 1,
		});
	});

	test('coerced schemas give the same constraints', () => {
		const schema = yup.object({
			text: yup.string().min(1).required(),
			num: yup.number().max(5),
			tags: yup.array(yup.string().required()).required(),
			list: yup.array(yup.string()),
		});

		expect(getConstraints(coerceFormValue(schema))).toEqual(
			getConstraints(schema),
		);
	});
});
