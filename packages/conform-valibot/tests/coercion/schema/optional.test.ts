import { check, number, object, optional, pipe, string } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('optional', () => {
	test('should pass also undefined', () => {
		const schema = object({
			name: optional(string()),
			age: optional(number()),
		});

		expect(parseFormData(new FormData(), { schema })).toMatchObject({
			success: true,
			data: {},
		});

		const output = parseFormData(createFormData('age', ''), { schema });

		expect(output).toMatchObject({
			success: true,
			data: { age: undefined },
		});
		expect(
			parseFormData(createFormData('age', '20'), { schema }),
		).toMatchObject({
			success: true,
			data: { age: 20 },
		});
		expect(
			parseFormData(createFormData('age', 'non number'), { schema }),
		).toMatchObject({
			error: { age: expect.anything() },
		});
	});

	test('should pass optional with pipe', () => {
		const schema = object({
			age: pipe(
				optional(number()),
				check(
					(value) => value == null || value > 0,
					'age must be greater than 0',
				),
			),
		});

		const output1 = parseFormData(createFormData('age', ''), { schema });
		expect(output1).toMatchObject({
			success: true,
			data: { age: undefined },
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

	test('should use default if required', () => {
		const default_ = 'default';

		const schema1 = object({ name: optional(string(), default_) });
		const output1 = parseFormData(createFormData('name', ''), {
			schema: schema1,
		});
		expect(output1).toMatchObject({
			success: true,
			data: { name: 'default' },
		});

		const schema2 = object({ name: optional(string(), () => default_) });
		const output2 = parseFormData(createFormData('name', ''), {
			schema: schema2,
		});
		expect(output2).toMatchObject({
			success: true,
			data: { name: 'default' },
		});

		const schema3 = object({ name: optional(string(), () => default_) });
		const output3 = parseFormData(createFormData('age', '30'), {
			schema: schema3,
		});
		expect(output3).toMatchObject({
			success: true,
			data: { name: 'default' },
		});
	});
});
