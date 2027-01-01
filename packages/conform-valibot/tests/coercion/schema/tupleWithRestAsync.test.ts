import {
	checkAsync,
	number,
	objectAsync,
	optionalAsync,
	pipeAsync,
	string,
	tupleWithRestAsync,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('tupleWithRestAsync', () => {
	test('should pass only tuples', async () => {
		const schema1 = objectAsync({
			tuple: tupleWithRestAsync([string()], optionalAsync(number())),
		});
		const input2 = createFormData('tuple[]', 'test');
		const output2 = await parseFormData(input2, { schema: schema1 });
		expect(output2).toMatchObject({
			success: true,
			data: { tuple: ['test'] },
		});
		const input3 = createFormData('tuple', 'test');
		input3.append('tuple', '');
		const output3 = await parseFormData(input3, { schema: schema1 });
		expect(output3).toMatchObject({
			success: true,
			data: { tuple: ['test', undefined] },
		});
		const input4 = createFormData('tuple', 'test');
		input4.append('tuple', '1');
		input4.append('tuple', '2');
		const output4 = await parseFormData(input4, { schema: schema1 });
		expect(output4).toMatchObject({
			success: true,
			data: { tuple: ['test', 1, 2] },
		});
	});

	test('should pass tuples with pipe', async () => {
		const schema = objectAsync({
			tuple: pipeAsync(
				tupleWithRestAsync([string()], optionalAsync(number())),
				checkAsync(
					async (v) => v.length > 2,
					'tuple must have more than 1 element',
				),
			),
		});
		const input = createFormData('tuple', 'test');
		input.append('tuple', '1');
		input.append('tuple', '2');
		const output = await parseFormData(input, { schema });
		expect(output).toMatchObject({
			success: true,
			data: { tuple: ['test', 1, 2] },
		});

		const errorInput = createFormData('tuple', 'test');
		errorInput.append('tuple', '1');
		expect(await parseFormData(errorInput, { schema })).toMatchObject({
			error: { tuple: expect.anything() },
		});
	});
});
