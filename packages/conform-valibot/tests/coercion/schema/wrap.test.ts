import {
	check,
	isoDate,
	literal,
	nullable,
	number,
	object,
	optional,
	pipe,
	string,
	union,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('wrap', () => {
	test('should pass also undefined', () => {
		const schema = object({ name: optional(nullable(string()), null) });
		const output = parseFormData(createFormData('name', ''), { schema });
		expect(output).toMatchObject({ success: true, data: { name: null } });
	});

	test('should pass with nested pipe object', () => {
		const schema = object({
			key1: string(),
			key2: optional(
				pipe(
					object({
						date: optional(pipe(string(), isoDate())),
					}),
					check((input) => input?.date !== '2000-01-01', 'Bad date'),
				),
			),
		});

		const input = createFormData('key1', 'valid');
		input.append('key2.date', '');

		const output = parseFormData(input, {
			schema,
		});

		expect(output).toMatchObject({
			success: true,
			data: { key1: 'valid', key2: {} },
		});
	});

	test('should pass with directly nested pipe object', () => {
		const schema = pipe(
			pipe(
				object({
					key: number(),
				}),
				check(({ key }) => key > 0, 'key is not positive'),
			),
			check(({ key }) => key % 2 === 0, 'key is not even'),
		);

		const output = parseFormData(createFormData('key', '2'), {
			schema,
		});
		expect(output).toMatchObject({
			success: true,
			data: { key: 2 },
		});

		const errorOutput1 = parseFormData(createFormData('key', '-2'), {
			schema,
		});
		expect(errorOutput1).toMatchObject({
			error: {
				'': ['key is not positive'],
			},
		});

		const errorOutput2 = parseFormData(createFormData('key', '1'), {
			schema,
		});
		expect(errorOutput2).toMatchObject({
			error: {
				'': ['key is not even'],
			},
		});
	});

	test('should coerce fields inside optional object', () => {
		const schema = object({
			nested: optional(object({ num: number() })),
		});

		const output = parseFormData(createFormData('nested.num', '42'), {
			schema,
		});
		expect(output).toMatchObject({
			success: true,
			data: { nested: { num: 42 } },
		});
	});

	test('should pass wrapped union', () => {
		const schema = object({
			union: optional(union([number(), literal('test')])),
		});

		const output1 = parseFormData(createFormData('union', '30'), { schema });
		expect(output1).toMatchObject({ success: true, data: { union: 30 } });

		const output2 = parseFormData(createFormData('union', 'test'), {
			schema,
		});
		expect(output2).toMatchObject({
			success: true,
			data: { union: 'test' },
		});

		const output3 = parseFormData(createFormData('union', ''), { schema });
		expect(output3).toMatchObject({
			success: true,
			data: { union: undefined },
		});

		const errorOutput = parseFormData(createFormData('union', 'non number'), {
			schema,
		});
		expect(errorOutput).toMatchObject({
			error: {
				union: expect.anything(),
			},
		});
	});
});
