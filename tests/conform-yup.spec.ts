import { describe, test, expect } from 'vitest';
import { parseWithYup, getYupConstraint } from '@conform-to/yup';
import * as yup from 'yup';
import { type Constraint, STATE } from '@conform-to/dom';
import { createFormData } from './helpers';

describe('conform-yup', () => {
	const maxDate = new Date();
	const schema = yup
		.object({
			text: yup
				.string()
				.required('required')
				.min(1, 'min')
				.max(100, 'max')
				.matches(/^[A-Z]{1-100}$/, 'regex'),
			tag: yup.string().required('required').oneOf(['x', 'y', 'z'], 'invalid'),
			number: yup.number().required().min(1, 'min').max(10, 'max'),
			timestamp: yup
				.date()
				.required('required')
				.min(new Date(1).toISOString(), 'min')
				.max(maxDate.toISOString(), 'max')
				.default(new Date()),
			options: yup
				.array(
					yup.string().required('required').oneOf(['a', 'b', 'c'], 'invalid'),
				)
				.required('required')
				.min(3, 'min')
				.test('nested', 'error', () => false),
			nested: yup
				.object({
					key: yup.string().required('required'),
				})
				.required('required'),
			list: yup
				.array(
					yup
						.object({
							key: yup.string().required('required'),
						})
						.required('required')
						.test('list-object', 'error', () => false),
				)
				.required('required')
				.max(0, 'max'),
		})
		.test('root', 'error', () => false);

	const payload = {
		text: '',
		tag: '',
		number: '99',
		timestamp: new Date(0).toISOString(),
		options: ['a', 'd'],
		nested: { key: '' },
		list: [{ key: '' }],
	};
	const error = {
		text: ['required', 'min', 'regex'],
		tag: ['required', 'invalid'],
		number: ['max'],
		timestamp: ['min'],
		'options[1]': ['invalid'],
		options: ['min', 'error'],
		'nested.key': ['required'],
		'list[0].key': ['required'],
		'list[0]': ['error'],
		list: ['max'],
		'': ['error'],
	};

	test('getYupConstraint', () => {
		const constraint: Record<string, Constraint> = {
			text: {
				required: true,
				minLength: 1,
				maxLength: 100,
				pattern: '^[A-Z]{1-100}$',
			},
			tag: {
				required: true,
				pattern: 'x|y|z',
			},
			number: {
				required: true,
				min: 1,
				max: 10,
			},
			timestamp: {
				required: true,
				min: new Date(1).toISOString(),
				max: maxDate.toISOString(),
			},
			options: {
				required: true,
				multiple: true,
			},
			'options[]': {
				required: true,
				pattern: 'a|b|c',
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
		};

		expect(getYupConstraint(schema)).toEqual(constraint);
	});

	test('parseWithYup', () => {
		const formData = createFormData([
			[STATE, JSON.stringify({ validated: {}, key: {} })],
			['text', payload.text],
			['tag', payload.tag],
			['number', payload.number],
			['timestamp', payload.timestamp],
			['options[0]', payload.options[0]],
			['options[1]', payload.options[1]],
			['nested.key', payload.nested.key],
			['list[0].key', payload.list[0].key],
		]);

		expect(parseWithYup(formData, { schema })).toEqual({
			status: 'error',
			payload,
			error,
			reply: expect.any(Function),
		});
	});

	test('parseWithYup groups issues at names that match a built-in property', () => {
		const schema = yup.object({
			toString: yup.string().min(5, 'Too short'),
		});

		expect(
			parseWithYup(createFormData([['toString', 'abc']]), { schema }),
		).toEqual({
			status: 'error',
			payload: { toString: 'abc' },
			error: { toString: ['Too short'] },
			reply: expect.any(Function),
		});
	});

	test('parseWithYup re-throws other errors named ValidationError', () => {
		for (const namedError of [
			Object.assign(new Error('unexpected'), { name: 'ValidationError' }),
			Object.assign(new Error('unexpected'), {
				name: 'ValidationError',
				inner: [],
			}),
			Object.assign(new Error('unexpected'), {
				name: 'ValidationError',
				inner: [null],
			}),
		]) {
			const schema = yup.object({
				text: yup.string().transform(() => {
					throw namedError;
				}),
			});

			expect(() =>
				parseWithYup(createFormData([['text', 'abc']]), { schema }),
			).toThrow(namedError);
		}
	});
});
