import * as yup from 'yup';
import { describe, expect, test } from 'vitest';
import {
	coerceFormValue,
	coerceStructure,
	configureCoercion,
} from '../coercion';
import * as future from '../future';
import { getResult } from './helpers/yup';

describe('coercion', () => {
	describe('coerceFormValue', () => {
		test('default behavior', () => {
			const schema = yup.object({
				text: yup.string().required(),
				num: yup.number().required(),
				flag: yup.boolean().required(),
				timestamp: yup.date().required(),
			});

			expect(
				getResult(coerceFormValue(schema), {
					text: 'hello',
					num: '123',
					flag: 'on',
					timestamp: '2023-01-01',
				}),
			).toEqual({
				success: true,
				data: {
					text: 'hello',
					num: 123,
					flag: true,
					timestamp: new Date('2023-01-01'),
				},
			});
		});

		test('empty values', () => {
			const schema = coerceFormValue(
				yup.object({
					text: yup.string(),
					num: yup.number(),
					flag: yup.boolean(),
					timestamp: yup.date(),
					file: yup.mixed<File>(),
					requiredText: yup.string().required('required'),
					requiredNum: yup.number().required('required'),
					requiredFlag: yup.boolean().required('required'),
					requiredFile: yup.mixed<File>().required('required'),
					withDefault: yup.string().default('fallback'),
					emptyDefault: yup.string().default(''),
				}),
			);
			const emptyFile = new File([], '');

			expect(
				getResult(schema, {
					text: '',
					num: '',
					flag: '',
					timestamp: '',
					file: emptyFile,
					requiredText: '',
					requiredNum: '',
					requiredFile: emptyFile,
					withDefault: '',
					emptyDefault: '',
				}),
			).toEqual({
				success: false,
				error: {
					requiredText: ['required'],
					requiredNum: ['required'],
					requiredFlag: ['required'],
					requiredFile: ['required'],
				},
			});
			expect(
				getResult(schema, {
					requiredText: 'text',
					requiredNum: '0',
					requiredFlag: 'on',
					requiredFile: new File(['hello'], 'example.txt'),
					withDefault: '',
					emptyDefault: '',
				}),
			).toEqual({
				success: true,
				data: {
					requiredText: 'text',
					requiredNum: 0,
					requiredFlag: true,
					requiredFile: expect.any(File),
					withDefault: 'fallback',
					emptyDefault: '',
				},
			});
		});

		test('invalid values', () => {
			const schema = coerceFormValue(
				yup.object({
					num: yup.number().typeError('invalid number'),
					timestamp: yup.date().typeError('invalid date'),
				}),
			);

			expect(getResult(schema, { num: 'abc', timestamp: 'abc' })).toEqual({
				success: false,
				error: {
					num: ['invalid number'],
					timestamp: ['invalid date'],
				},
			});
		});

		test('array', () => {
			const schema = coerceFormValue(
				yup.object({
					tags: yup.array(yup.string().required()).min(1, 'min'),
					numbers: yup.array(yup.number().required()),
					files: yup.array(yup.mixed<File>().required()),
				}),
			);
			const file = new File(['hello'], 'example.txt');

			// single value wrapped into a list
			expect(
				getResult(schema, { tags: 'a', numbers: '1', files: file }),
			).toEqual({
				success: true,
				data: { tags: ['a'], numbers: [1], files: [file] },
			});

			// list of values
			expect(
				getResult(schema, { tags: ['a', 'b'], numbers: ['1', '2'] }),
			).toEqual({
				success: true,
				data: { tags: ['a', 'b'], numbers: [1, 2], files: [] },
			});

			// missing and empty values become an empty list
			expect(
				getResult(schema, { numbers: '', files: new File([], '') }),
			).toEqual({
				success: false,
				error: { tags: ['min'] },
			});
		});

		test('array keeps an explicit default', () => {
			const schema = coerceFormValue(
				yup.object({
					tags: yup.array(yup.string().required()).default(['default']),
				}),
			);

			expect(getResult(schema, {})).toEqual({
				success: true,
				data: { tags: ['default'] },
			});
			expect(getResult(schema, { tags: '' })).toEqual({
				success: true,
				data: { tags: ['default'] },
			});
			expect(getResult(schema, { tags: [] })).toEqual({
				success: true,
				data: { tags: [] },
			});
		});

		test('empty files for other types', () => {
			const schema = coerceFormValue(
				yup.object({
					text: yup.string().required('required'),
					num: yup.number().required('required'),
					timestamp: yup.date().required('required'),
				}),
			);
			const emptyFile = new File([], '');

			expect(
				getResult(schema, {
					text: emptyFile,
					num: emptyFile,
					timestamp: emptyFile,
				}),
			).toEqual({
				success: false,
				error: {
					text: ['required'],
					num: ['required'],
					timestamp: ['required'],
				},
			});
		});

		test('nested object', () => {
			const schema = coerceFormValue(
				yup.object({
					address: yup.object({
						city: yup.string().required('required'),
						zip: yup.number().required('required'),
					}),
					items: yup.array(
						yup.object({
							name: yup.string().required('required'),
							quantity: yup.number().required('required').min(1, 'min'),
						}),
					),
				}),
			);

			expect(
				getResult(schema, {
					items: [
						{ name: 'a', quantity: '0' },
						{ name: '', quantity: '2' },
					],
				}),
			).toEqual({
				success: false,
				error: {
					'address.city': ['required'],
					'address.zip': ['required'],
					'items[0].quantity': ['min'],
					'items[1].name': ['required'],
				},
			});
		});

		test('tuple', () => {
			const schema = coerceFormValue(
				yup.object({
					range: yup.tuple([yup.number().required(), yup.date().required()]),
				}),
			);

			expect(getResult(schema, { range: ['1', '2023-01-01'] })).toEqual({
				success: true,
				data: { range: [1, new Date('2023-01-01')] },
			});
		});

		test('when', () => {
			const derived = coerceFormValue(
				yup.object({
					paid: yup.boolean(),
					amount: yup
						.number()
						.when('paid', ([paid], schema) =>
							paid === true ? schema.required('required') : schema,
						),
				}),
			);

			expect(getResult(derived, { paid: 'on', amount: '' })).toEqual({
				success: false,
				error: { amount: ['required'] },
			});
			expect(getResult(derived, { paid: 'on', amount: '5' })).toEqual({
				success: true,
				data: { paid: true, amount: 5 },
			});
			expect(getResult(derived, { amount: '' })).toEqual({
				success: true,
				data: {},
			});

			// A condition may return a new schema instead of one derived from the base
			const replaced = coerceFormValue(
				yup.object({
					paid: yup.boolean(),
					amount: yup
						.string()
						.when('paid', ([paid], schema) =>
							paid === true ? yup.number().required('required') : schema,
						),
				}),
			);

			expect(getResult(replaced, { paid: 'on', amount: '' })).toEqual({
				success: false,
				error: { amount: ['required'] },
			});
			expect(getResult(replaced, { paid: 'on', amount: '5' })).toEqual({
				success: true,
				data: { paid: true, amount: 5 },
			});
		});

		test('lazy', () => {
			type Tree = {
				value: number;
				children?: Tree[];
			};

			const treeSchema: yup.ObjectSchema<Tree> = yup.object({
				value: yup.number().required(),
				children: yup.array(yup.lazy(() => treeSchema)),
			});
			const schema = coerceFormValue(treeSchema);

			// string coercion in nested lazy structure
			expect(
				getResult(schema, {
					value: '42',
					children: [{ value: '1', children: [{ value: '2' }] }],
				}),
			).toEqual({
				success: true,
				data: {
					value: 42,
					children: [{ value: 1, children: [{ value: 2, children: [] }] }],
				},
			});

			// empty string stripped to undefined (validation fails)
			expect(
				getResult(schema, { value: '', children: [{ value: '' }] }),
			).toEqual({
				success: false,
				error: {
					value: expect.any(Array),
					'children[0].value': expect.any(Array),
				},
			});
		});

		test('boolean values cast by yup', () => {
			const schema = coerceFormValue(yup.boolean().required());

			expect(schema.validateSync('on')).toBe(true);
			expect(schema.validateSync('true')).toBe(true);
			expect(schema.validateSync('false')).toBe(false);
			expect(() => schema.validateSync('other')).toThrow();
		});

		test('strict schemas are not coerced', () => {
			const schema = coerceFormValue(yup.number().strict());

			expect(() => schema.validateSync('1')).toThrow();
		});

		test('caching', () => {
			const schema = yup.object({ text: yup.string() });
			const coerced = coerceFormValue(schema);

			expect(coerceFormValue(schema)).toBe(coerced);
			expect(coerceFormValue(coerced)).toBe(coerced);
		});

		test('does not change the original schema', () => {
			const schema = yup.object({ num: yup.number() });

			coerceFormValue(schema);

			expect(() => schema.validateSync({ num: '' })).toThrow();
		});

		// Yup supports Standard Schema from 1.7
		test.skipIf(!('~standard' in yup.object()))('standard schema', async () => {
			const schema = coerceFormValue(
				yup.object({ num: yup.number().required() }),
			);

			expect(await schema['~standard'].validate({ num: '1' })).toEqual({
				value: { num: 1 },
			});
		});
	});

	describe('coerceStructure', () => {
		test('number', () => {
			const schema = coerceStructure(yup.number().min(1).max(10).required());

			// string
			expect(schema.validateSync('6')).toBe(6);
			expect(schema.validateSync('abc')).toBeNaN();
			expect(schema.validateSync('')).toBeNaN();
			expect(schema.validateSync(' ')).toBeNaN();
			expect(schema.validateSync('0')).toBe(0);
			expect(schema.validateSync('100')).toBe(100);

			// number
			expect(schema.validateSync(42)).toBe(42);
			expect(schema.validateSync(NaN)).toBeNaN();

			// invalid type
			expect(() => schema.validateSync(true)).toThrow();
		});

		test('string', () => {
			const schema = coerceStructure(
				yup.string().min(3).email().trim().required(),
			);

			expect(schema.validateSync('hi')).toBe('hi');
			expect(schema.validateSync('not-an-email')).toBe('not-an-email');
			expect(schema.validateSync('  spaced  ')).toBe('  spaced  ');
			expect(schema.validateSync('')).toBe('');

			// invalid type
			expect(() => schema.validateSync(42)).toThrow();
		});

		test('boolean', () => {
			const schema = coerceStructure(yup.boolean().isTrue().required());

			expect(schema.validateSync('on')).toBe(true);
			expect(schema.validateSync('')).toBe(false);
			expect(schema.validateSync('true')).toBe(false);
			expect(schema.validateSync('other')).toBe(false);
			expect(schema.validateSync(true)).toBe(true);
			expect(schema.validateSync(false)).toBe(false);

			// invalid type
			expect(() => schema.validateSync(42)).toThrow();
		});

		test('date', () => {
			const schema = coerceStructure(
				yup.date().min(new Date(1)).max(new Date(10)).required(),
			);

			expect(schema.validateSync(new Date(5).toISOString())).toEqual(
				new Date(5),
			);
			expect(schema.validateSync(new Date(0).toISOString())).toEqual(
				new Date(0),
			);
			expect(schema.validateSync('abc').getTime()).toBeNaN();
			expect(schema.validateSync('').getTime()).toBeNaN();

			// each invalid date is a new one
			schema.validateSync('abc').setTime(0);
			expect(schema.validateSync('abc').getTime()).toBeNaN();

			// invalid type
			expect(() => schema.validateSync(42)).toThrow();
		});

		test('oneOf', () => {
			const schema = coerceStructure(
				yup.string().oneOf(['active', 'inactive']).required(),
			);

			expect(schema.validateSync('active')).toBe('active');

			// constrained values are still checked
			expect(() => schema.validateSync('bogus')).toThrow();
		});

		test('object', () => {
			const schema = coerceStructure(
				yup
					.object({
						name: yup.string().min(3).required(),
						age: yup.number().min(0).required(),
						email: yup.string().email().required(),
					})
					.noUnknown(),
			);

			// `noUnknown()` strips extra keys instead of rejecting them
			expect(
				schema.validateSync({
					name: 'Jo',
					age: 'abc',
					email: 'not-an-email',
					extra: 'key',
				}),
			).toEqual({
				name: 'Jo',
				age: NaN,
				email: 'not-an-email',
			});

			// nested object defaults to {}
			const nested = coerceStructure(
				yup.object({
					inner: yup.object({ text: yup.string() }),
				}),
			);

			expect(nested.validateSync({})).toEqual({ inner: {} });

			// missing list becomes []
			const withArray = coerceStructure(
				yup.object({
					title: yup.string().required(),
					tasks: yup
						.array(yup.object({ content: yup.string().required() }))
						.min(1)
						.required(),
				}),
			);

			expect(withArray.validateSync({ title: 'hello' })).toEqual({
				title: 'hello',
				tasks: [],
			});
		});

		test('array', () => {
			const schema = coerceStructure(
				yup.array(yup.number().min(0).required()).min(1),
			);

			expect(schema.validateSync(['1', 'abc', '3'])).toEqual([1, NaN, 3]);
			expect(schema.validateSync('5')).toEqual([5]);
			expect(schema.validateSync(undefined)).toEqual([]);
			expect(schema.validateSync([])).toEqual([]);
			expect(schema.validateSync([1, 2, 3])).toEqual([1, 2, 3]);
		});

		test('optional and nullable', () => {
			expect(coerceStructure(yup.number()).validateSync(undefined)).toBe(
				undefined,
			);
			expect(
				coerceStructure(yup.number().nullable()).validateSync(null),
			).toBeNull();
			expect(() =>
				coerceStructure(yup.number().required()).validateSync(undefined),
			).toThrow();
		});

		test('transform and default', () => {
			expect(
				coerceStructure(
					yup.string().transform((value: string) => value.toUpperCase()),
				).validateSync('hello'),
			).toBe('hello');
			expect(
				coerceStructure(yup.string().default('N/A')).validateSync(undefined),
			).toBeUndefined();
			expect(
				coerceStructure(yup.number().default(0)).validateSync(undefined),
			).toBeUndefined();
		});

		test('cast', () => {
			const schema = coerceStructure(
				yup.object({
					name: yup.string().required(),
					age: yup.number().required(),
					tags: yup.array(yup.string().required()),
				}),
			);

			expect(schema.cast({ age: 'abc' }, { assert: false })).toEqual({
				age: NaN,
				tags: [],
			});
		});

		test('when', () => {
			const schema = coerceStructure(
				yup.object({
					paid: yup.boolean(),
					amount: yup
						.number()
						.when('paid', ([paid], schema) =>
							paid === true ? schema.min(5) : yup.number().max(1),
						),
				}),
			);

			expect(schema.validateSync({ paid: 'on', amount: '3' })).toEqual({
				paid: true,
				amount: 3,
			});
			expect(schema.validateSync({ amount: 'abc' })).toEqual({
				amount: NaN,
			});
		});

		test('lazy', () => {
			type Tree = {
				value: number;
				children?: Tree[];
			};

			const treeSchema: yup.ObjectSchema<Tree> = yup.object({
				value: yup.number().min(10).required(),
				children: yup.array(yup.lazy(() => treeSchema)),
			});
			const schema = coerceStructure(treeSchema);

			expect(
				schema.validateSync({
					value: '42',
					children: [{ value: 'abc', children: [] }],
				}),
			).toEqual({
				value: 42,
				children: [{ value: NaN, children: [] }],
			});
		});
	});

	describe('configureCoercion', () => {
		const schema = yup.object({
			title: yup.string().required('required'),
			count: yup.number().integer('invalid').required('required'),
			date: yup.date().required('required'),
			confirmed: yup.boolean().required('required'),
			file: yup.mixed<File>().required('required'),
		});

		test('replaces the coercion of another configuration', () => {
			const { coerceFormValue: coerceDoubled } = configureCoercion({
				type: { number: (text) => Number(text) * 2 },
			});
			const coerced = coerceFormValue(yup.number().max(5));

			expect(coerced.validateSync('3')).toBe(3);
			expect(coerceDoubled(coerced).validateSync('2')).toBe(4);
			expect(() => coerceDoubled(coerced).validateSync('3')).toThrow();

			// transforms added after the coercion are kept
			expect(
				coerceDoubled(coerced.transform((value) => value + 1)).validateSync(
					'2',
				),
			).toBe(5);

			// the default coercion of an object drops another configuration's
			const { coerceFormValue: coerceCustom } = configureCoercion({
				customize: (schema) =>
					schema.type === 'object' ? () => ({ name: 'custom' }) : null,
			});
			const custom = coerceCustom(yup.object({ name: yup.string() }));

			expect(custom.validateSync({ name: 'text' })).toEqual({
				name: 'custom',
			});
			expect(coerceFormValue(custom).validateSync({ name: 'text' })).toEqual({
				name: 'text',
			});

			// a custom list coercion drops the empty list default of the default one
			const { coerceFormValue: coerceJson } = configureCoercion({
				customize: (schema) =>
					schema.type === 'array'
						? (value) => (typeof value === 'string' ? JSON.parse(value) : value)
						: null,
			});
			const list = yup.object({ tags: yup.array(yup.string()).required() });

			expect(getResult(coerceJson(list), {})).toEqual({
				success: false,
				error: { tags: ['tags is a required field'] },
			});
			expect(getResult(coerceJson(coerceFormValue(list)), {})).toEqual(
				getResult(coerceJson(list), {}),
			);
			expect(getResult(coerceFormValue(coerceJson(list)), {})).toEqual({
				success: true,
				data: { tags: [] },
			});
		});

		test('stripEmptyString', () => {
			const exampleFile = new File(['hello', 'world'], 'example.txt');

			expect(
				getResult(
					configureCoercion({
						stripEmptyString: (value) => {
							const trimmed = value.trim();
							return trimmed === '' ? undefined : trimmed;
						},
					}).coerceFormValue(schema),
					{
						title: ' ',
						count: ' ',
						date: ' ',
						confirmed: ' ',
						file: exampleFile,
					},
				),
			).toEqual({
				success: false,
				error: {
					title: ['required'],
					count: ['required'],
					date: ['required'],
					confirmed: ['required'],
				},
			});
		});

		test('type', () => {
			const exampleFile = new File(['hello', 'world'], 'example.txt');

			expect(
				getResult(
					configureCoercion({
						type: {
							number: (text) => Number(text.trim().replace(/,/g, '')),
							boolean: (text) => text === 'yes',
						},
					}).coerceFormValue(schema),
					{
						title: ' example ',
						count: ' 123,456 ',
						date: '1970-01-01',
						confirmed: 'yes',
						file: exampleFile,
					},
				),
			).toEqual({
				success: true,
				data: {
					title: ' example ',
					count: 123456,
					date: new Date('1970-01-01'),
					confirmed: true,
					file: exampleFile,
				},
			});
		});

		test('customize', () => {
			const Payment = yup.object({
				count: yup.number().integer('invalid').required('required'),
				date: yup.date().required('required'),
				confirmed: yup.boolean().required('required'),
			});
			const paymentSchema = yup.object({
				title: yup.string().required('required'),
				payment: Payment,
			});

			expect(
				getResult(
					configureCoercion({
						customize(schema) {
							if (schema === Payment) {
								return (value) => {
									if (typeof value !== 'string') {
										throw new Error('Expected string input for payment');
									}

									return JSON.parse(value);
								};
							}

							return null;
						},
					}).coerceFormValue(paymentSchema),
					{
						title: 'Test',
						payment: JSON.stringify({
							count: 123,
							confirmed: true,
						}),
					},
				),
			).toEqual({
				success: false,
				error: {
					'payment.date': ['required'],
				},
			});
		});
	});
});

describe('future export: coercion', () => {
	test('coerceFormValue parses timezone-less datetime as UTC by default', () => {
		const schema = future.coerceFormValue(yup.date().required());
		const date = schema.validateSync('2026-01-01T12:00:00.000');

		expect(date.toISOString()).toBe('2026-01-01T12:00:00.000Z');
	});

	test('coerceFormValue preserves explicit timezone offsets', () => {
		const schema = future.coerceFormValue(yup.date().required());
		const date = schema.validateSync('2026-01-01T12:00:00+08:00');

		expect(date.toISOString()).toBe('2026-01-01T04:00:00.000Z');
	});

	test.skipIf(typeof document === 'undefined')(
		'coerceFormValue parses datetime-local input as UTC by default',
		() => {
			const form = document.createElement('form');
			const input = document.createElement('input');

			input.type = 'datetime-local';
			input.name = 'startsAt';
			input.value = '2026-01-01T12:34';
			form.append(input);

			const value = new FormData(form).get('startsAt');

			expect(value).toBe('2026-01-01T12:34');
			expect(
				future.coerceFormValue(yup.date().required()).validateSync(value),
			).toEqual(new Date('2026-01-01T12:34:00.000Z'));
		},
	);

	test('configureCoercion supports overriding date coercion', () => {
		const fixedDate = new Date('2020-01-02T03:04:05.006Z');
		const { coerceFormValue, coerceStructure } = future.configureCoercion({
			type: {
				date: () => fixedDate,
			},
		});

		expect(
			coerceFormValue(yup.date().required()).validateSync(
				'2026-01-01T12:00:00.000',
			),
		).toEqual(fixedDate);
		expect(
			coerceStructure(yup.date().required()).validateSync(
				'2026-01-01T12:00:00.000',
			),
		).toEqual(fixedDate);
	});
});
