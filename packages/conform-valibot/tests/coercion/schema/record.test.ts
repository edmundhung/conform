import {
	boolean,
	minValue,
	number,
	object,
	parse,
	pipe,
	record,
	string,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { coerceFormValue, coerceStructure } from '../../../coercion';
import { parseWithValibot } from '../../../parse';
import { createFormData } from '../../helpers/FormData';

describe('record', () => {
	test('should coerce the values', () => {
		const schema = object({
			scores: record(string(), number()),
			flags: record(string(), object({ enabled: boolean() })),
		});
		const input = createFormData('scores.a', '1');
		input.append('scores.b', '2');
		input.append('flags.a.enabled', 'on');

		expect(parseWithValibot(input, { schema })).toMatchObject({
			status: 'success',
			value: {
				scores: { a: 1, b: 2 },
				flags: { a: { enabled: true } },
			},
		});

		input.append('scores.c', 'invalid');

		expect(parseWithValibot(input, { schema })).toMatchObject({
			error: { 'scores.c': expect.anything() },
		});
	});

	test('should coerce the values without validation', () => {
		const schema = object({
			scores: record(string(), pipe(number(), minValue(10))),
		});

		expect(parse(coerceStructure(schema), { scores: { a: '1' } })).toEqual({
			scores: { a: 1 },
		});
	});

	test('should coerce the values with Standard Schema', async () => {
		const schema = coerceFormValue(record(string(), number()));

		expect(await schema['~standard'].validate({ a: '1' })).toEqual({
			typed: true,
			value: { a: 1 },
		});
	});
});
