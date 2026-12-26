import * as yup from 'yup';
import { formatIssues } from '@conform-to/dom/future';
import { describe, expect, test } from 'vitest';
import { formatResult } from '../format';

function getError(schema: yup.AnySchema, value: unknown, abortEarly = false) {
	try {
		schema.validateSync(value, { abortEarly });
	} catch (error) {
		return error;
	}

	throw new Error('Expected validation to fail');
}

describe('formatResult', () => {
	const schema = yup
		.object({
			name: yup.string().required('name required').min(3, 'name too short'),
			items: yup
				.array(
					yup.object({
						title: yup.string().required('title required'),
						tags: yup.array(yup.string().required('tag required')),
					}),
				)
				.max(2, 'too many items'),
		})
		.test('root', 'form error', (value) => value.name !== 'invalid');

	test('groups errors by field name', () => {
		expect(
			formatResult(
				getError(schema, {
					name: '',
					items: [{ title: '' }, { title: 'ok', tags: ['a', ''] }, {}],
				}),
			),
		).toEqual({
			formErrors: null,
			fieldErrors: {
				name: ['name required', 'name too short'],
				'items[0].title': ['title required'],
				'items[1].tags[1]': ['tag required'],
				'items[2].title': ['title required'],
				items: ['too many items'],
			},
		});
	});

	test('form errors', () => {
		expect(formatResult(getError(schema, { name: 'invalid' }))).toEqual({
			formErrors: ['form error'],
			fieldErrors: {},
		});
	});

	test('multiple errors for the same field', () => {
		const schema = yup.object({
			password: yup
				.string()
				.min(8, 'too short')
				.matches(/[0-9]/, 'needs a number'),
		});

		expect(formatResult(getError(schema, { password: 'abc' }))).toEqual({
			formErrors: null,
			fieldErrors: {
				password: ['too short', 'needs a number'],
			},
		});
	});

	test('abortEarly', () => {
		expect(formatResult(getError(schema, { name: '' }, true))).toEqual({
			formErrors: null,
			fieldErrors: {
				name: ['name required'],
			},
		});
	});

	test('keys with a dot', () => {
		const schema = yup.object({
			'a.b': yup.string().required('required'),
			nested: yup.object({ 'c.d': yup.string().required('required') }),
		});

		expect(formatResult(getError(schema, {}))).toEqual({
			formErrors: null,
			fieldErrors: {
				'a.b': ['required'],
				'nested.c.d': ['required'],
			},
		});
	});

	test('quoted indexes', () => {
		// Yup before 1.4 quotes the indexes of nested lists
		const schema = yup.object().test('quoted', function () {
			return this.createError({
				path: 'items[0].tags["1"]',
				message: 'invalid',
			});
		});

		expect(formatResult(getError(schema, {}))).toEqual({
			formErrors: null,
			fieldErrors: {
				'items[0].tags[1]': ['invalid'],
			},
		});
	});

	test('async validation', async () => {
		const schema = yup.object({
			username: yup
				.string()
				.test('unique', 'already taken', async (value) => value !== 'admin'),
		});

		const error = await schema
			.validate({ username: 'admin' }, { abortEarly: false })
			.catch((error) => error);

		expect(formatResult(error)).toEqual({
			formErrors: null,
			fieldErrors: {
				username: ['already taken'],
			},
		});
	});

	// Yup supports Standard Schema from 1.7, but reports indexes as strings.
	// Conform reads them as indexes using the submitted value.
	test.skipIf(!('~standard' in yup.object()))(
		'standard schema issues get the same names',
		async () => {
			const value = {
				name: 'invalid',
				items: [{ title: '' }, { title: 'ok', tags: ['a', ''] }, {}],
			};
			const result = await schema['~standard'].validate(value);

			expect(formatIssues(result.issues ?? [], value)).toEqual(
				formatResult(getError(schema, value)),
			);
		},
	);

	test('formatIssues', () => {
		expect(
			formatResult(getError(schema, { name: 'ab', items: [{}] }), {
				formatIssues(issues, name) {
					return issues.map((issue) => ({
						name,
						type: issue.type,
						message: issue.message,
					}));
				},
			}),
		).toEqual({
			formErrors: null,
			fieldErrors: {
				name: [{ name: 'name', type: 'min', message: 'name too short' }],
				'items[0].title': [
					{
						name: 'items[0].title',
						type: 'optionality',
						message: 'title required',
					},
				],
			},
		});
	});

	test('re-throws other errors', () => {
		const error = new Error('unexpected');

		expect(() => formatResult(error)).toThrow(error);

		// not from Yup, despite the name
		const namedError = Object.assign(new Error('unexpected'), {
			name: 'ValidationError',
		});

		expect(() => formatResult(namedError)).toThrow(namedError);

		const namedErrorWithInner = Object.assign(new Error('unexpected'), {
			name: 'ValidationError',
			inner: [],
		});

		expect(() => formatResult(namedErrorWithInner)).toThrow(
			namedErrorWithInner,
		);
	});

	test('issues at "__proto__" are not supported', () => {
		const schema = yup.object().test('proto', function () {
			return this.createError({ path: '__proto__', message: 'invalid' });
		});

		expect(() => formatResult(getError(schema, {}))).toThrow(
			'Issues at "__proto__" are not supported',
		);
	});
});
