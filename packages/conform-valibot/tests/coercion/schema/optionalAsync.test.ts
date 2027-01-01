import {
	checkAsync,
	number,
	objectAsync,
	optionalAsync,
	pipeAsync,
	string,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('optionalAsync', () => {
	test('should pass also undefined', async () => {
		const schema = objectAsync({
			name: optionalAsync(string()),
			age: optionalAsync(number()),
		});

		expect(await parseFormData(new FormData(), { schema })).toMatchObject({
			success: true,
			data: {},
		});

		const output = await parseFormData(createFormData('age', ''), {
			schema,
		});

		expect(output).toMatchObject({
			success: true,
			data: { age: undefined },
		});
		expect(
			await parseFormData(createFormData('age', '20'), { schema }),
		).toMatchObject({
			success: true,
			data: { age: 20 },
		});
		expect(
			await parseFormData(createFormData('age', 'non number'), { schema }),
		).toMatchObject({
			error: { age: expect.anything() },
		});
	});

	test('should pass optional with pipe', async () => {
		const schema = objectAsync({
			age: pipeAsync(
				optionalAsync(number()),
				checkAsync(
					async (value) => value == null || value > 0,
					'age must be greater than 0',
				),
			),
		});

		const output1 = await parseFormData(createFormData('age', ''), {
			schema,
		});
		expect(output1).toMatchObject({
			success: true,
			data: { age: undefined },
		});

		const output2 = await parseFormData(createFormData('age', '20'), {
			schema,
		});
		expect(output2).toMatchObject({
			success: true,
			data: { age: 20 },
		});

		const errorOutput = await parseFormData(createFormData('age', '0'), {
			schema,
		});
		expect(errorOutput).toMatchObject({
			error: { age: expect.anything() },
		});
	});

	test('should use default if required', async () => {
		const default_ = 'default';

		const schema1 = objectAsync({ name: optionalAsync(string(), default_) });
		const output1 = await parseFormData(createFormData('name', ''), {
			schema: schema1,
		});
		expect(output1).toMatchObject({
			success: true,
			data: { name: 'default' },
		});

		const schema2 = objectAsync({
			name: optionalAsync(string(), () => default_),
		});
		const output2 = await parseFormData(createFormData('name', ''), {
			schema: schema2,
		});
		expect(output2).toMatchObject({
			success: true,
			data: { name: 'default' },
		});

		const schema3 = objectAsync({
			name: optionalAsync(string(), () => default_),
		});
		const output3 = await parseFormData(createFormData('age', '30'), {
			schema: schema3,
		});
		expect(output3).toMatchObject({
			success: true,
			data: { name: 'default' },
		});
	});
});
