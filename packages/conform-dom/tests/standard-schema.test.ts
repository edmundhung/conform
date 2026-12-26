import { describe, expect, test } from 'vitest';
import { formatIssues } from '../standard-schema';

describe('formatIssues', () => {
	test('groups issues by name', () => {
		expect(
			formatIssues([
				{ path: [], message: 'Form is invalid' },
				{ path: ['email'], message: 'Required' },
				{ path: ['email'], message: 'Invalid email' },
				{ path: [{ key: 'items' }, { key: 0 }, 'name'], message: 'Required' },
			]),
		).toEqual({
			formErrors: ['Form is invalid'],
			fieldErrors: {
				email: ['Required', 'Invalid email'],
				'items[0].name': ['Required'],
			},
		});
	});

	test('keeps keys made of digits without the submitted value', () => {
		expect(
			formatIssues([{ path: ['items', '0', 'name'], message: 'Required' }]),
		).toEqual({
			formErrors: null,
			fieldErrors: {
				'items.0.name': ['Required'],
			},
		});
	});

	test('uses the submitted value to tell indexes from keys made of digits', () => {
		expect(
			formatIssues(
				[
					// e.g. Yup reports array indexes as strings
					{ path: ['items', '0', 'name'], message: 'Required' },
					{ path: ['items', '1', 'tags', '2'], message: 'Too short' },
					{ path: [{ key: 'items' }, { key: '1' }], message: 'Invalid' },
					// a single value coerced to a list, or to a list of lists
					{ path: ['tags', '0'], message: 'Too short' },
					{ path: ['matrix', '0', '0'], message: 'Too short' },
					// an object with keys made of digits
					{ path: ['quantities', '123'], message: 'Too many' },
					// missing from the submitted value
					{ path: ['missing', '0'], message: 'Required' },
				],
				{
					items: [{ name: '' }, { tags: ['a', 'b', 'c'] }],
					tags: 'a',
					matrix: 'a',
					quantities: { '123': '9' },
				},
			),
		).toEqual({
			formErrors: null,
			fieldErrors: {
				'items[0].name': ['Required'],
				'items[1].tags[2]': ['Too short'],
				'items[1]': ['Invalid'],
				'tags[0]': ['Too short'],
				'matrix[0][0]': ['Too short'],
				'quantities.123': ['Too many'],
				'missing.0': ['Required'],
			},
		});
	});

	test('throws on unsupported path segments', () => {
		expect(() =>
			formatIssues([{ path: [Symbol('key')], message: 'Invalid' }]),
		).toThrow('Only string or numeric path segment schemes are supported');
	});
});
