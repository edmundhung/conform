import {
	check,
	nonNullish,
	number,
	object,
	optional,
	pipe,
	undefined_,
	union,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('nonOptional', () => {
	test('should not pass undefined', () => {
		const schema1 = object({
			item: nonNullish(optional(number())),
		});
		const input1 = createFormData('item', '1');
		const output1 = parseFormData(input1, { schema: schema1 });
		expect(output1).toMatchObject({ success: true, data: { item: 1 } });
		expect(
			parseFormData(createFormData('item', 'non Number'), {
				schema: schema1,
			}),
		).toMatchObject({
			error: { item: expect.anything() },
		});
		expect(
			parseFormData(createFormData('item2', 'non Param'), {
				schema: schema1,
			}),
		).toMatchObject({
			error: {
				item: expect.anything(),
			},
		});

		const schema2 = object({
			item: nonNullish(union([number(), undefined_()])),
		});
		const output2 = parseFormData(input1, { schema: schema2 });
		expect(output2).toMatchObject({ success: true, data: { item: 1 } });
		expect(
			parseFormData(createFormData('item', 'non Number'), {
				schema: schema2,
			}),
		).toMatchObject({
			error: {
				item: expect.anything(),
			},
		});
		expect(
			parseFormData(createFormData('item2', 'non Param'), {
				schema: schema2,
			}),
		).toMatchObject({
			error: {
				item: expect.anything(),
			},
		});
	});

	test('should pass nonNullish with pipe', () => {
		const schema = object({
			age: pipe(
				nonNullish(optional(number())),
				check((value) => value > 0, 'age must be greater than 0'),
			),
		});

		const output1 = parseFormData(createFormData('age', ''), { schema });
		expect(output1).toMatchObject({
			error: {
				age: expect.anything(),
			},
		});

		const output2 = parseFormData(createFormData('age', '20'), { schema });
		expect(output2).toMatchObject({
			success: true,
			data: { age: 20 },
		});

		const errorOutput = parseFormData(createFormData('age', '0'), {
			schema,
		});
		expect(errorOutput).toMatchObject({
			error: { age: expect.anything() },
		});
	});
});
