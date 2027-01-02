import {
	check,
	number,
	objectAsync,
	objectWithRestAsync,
	optional,
	pipeAsync,
	string,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('objectWithRestAsync', () => {
	test('should pass only objects', async () => {
		const schema1 = objectAsync({
			obj: objectWithRestAsync({ key1: string() }, optional(number())),
		});
		const input1 = createFormData('obj.key1', 'test');
		input1.append('obj.key2', '123');
		const output1 = await parseFormData(input1, { schema: schema1 });
		expect(output1).toMatchObject({
			success: true,
			data: { obj: { key1: 'test', key2: 123 } },
		});

		input1.append('obj.key3', '');
		const output2 = await parseFormData(input1, { schema: schema1 });
		expect(output2).toMatchObject({
			success: true,
			data: { obj: { key1: 'test', key2: 123, key3: undefined } },
		});

		const input2 = new FormData();
		const output3 = await parseFormData(input2, { schema: schema1 });
		expect(output3).toMatchObject({
			error: {
				'obj.key1': expect.anything(),
			},
		});
	});

	test('should pass objects with pipe', async () => {
		const schema = objectAsync({
			obj: pipeAsync(
				objectWithRestAsync({ key1: string() }, optional(number())),
				// eslint-disable-next-line no-prototype-builtins
				check((v) => v.hasOwnProperty('key2'), 'key2 is required'),
			),
		});

		const input = createFormData('obj.key1', 'has key2');
		input.append('obj.key2', '123');
		const output = await parseFormData(input, {
			schema,
		});
		expect(output).toMatchObject({
			success: true,
			data: { obj: { key1: 'has key2', key2: 123 } },
		});

		const errorOutput = await parseFormData(
			createFormData('obj.key1', 'not has key2'),
			{
				schema,
			},
		);
		expect(errorOutput).toMatchObject({
			error: {
				obj: expect.anything(),
			},
		});
	});
});
