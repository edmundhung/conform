import {
	checkAsync,
	isoDate,
	literal,
	nullableAsync,
	number,
	object,
	objectAsync,
	optionalAsync,
	pipeAsync,
	string,
	unionAsync,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('wrapAsync', () => {
	test('should pass also undefined', async () => {
		const schema = objectAsync({
			name: optionalAsync(nullableAsync(string()), null),
		});
		const output = await parseFormData(createFormData('name', ''), {
			schema,
		});
		expect(output).toMatchObject({ success: true, data: { name: null } });
	});

	test('should pass with nested pipe object', async () => {
		const schema = objectAsync({
			key1: string(),
			key2: optionalAsync(
				pipeAsync(
					objectAsync({
						date: optionalAsync(pipeAsync(string(), isoDate())),
					}),
					checkAsync((input) => input?.date !== '2000-01-01', 'Bad date'),
				),
			),
		});

		const input = createFormData('key1', 'valid');
		input.append('key2.date', '');

		const output = await parseFormData(input, {
			schema,
		});

		expect(output).toMatchObject({
			success: true,
			data: { key1: 'valid', key2: {} },
		});
	});

	test('should pass with directly nested pipe object', async () => {
		const schema = pipeAsync(
			pipeAsync(
				objectAsync({
					key: number(),
				}),
				checkAsync(({ key }) => key > 0, 'key is not positive'),
			),
			checkAsync(({ key }) => key % 2 === 0, 'key is not even'),
		);

		const output = await parseFormData(createFormData('key', '2'), {
			schema,
		});
		expect(output).toMatchObject({
			success: true,
			data: { key: 2 },
		});

		const errorOutput1 = await parseFormData(createFormData('key', '-2'), {
			schema,
		});
		expect(errorOutput1).toMatchObject({
			error: {
				'': ['key is not positive'],
			},
		});

		const errorOutput2 = await parseFormData(createFormData('key', '1'), {
			schema,
		});
		expect(errorOutput2).toMatchObject({
			error: {
				'': ['key is not even'],
			},
		});
	});

	test('should pass sync object with async pipe', async () => {
		const schema = pipeAsync(
			object({
				key: string(),
			}),
			checkAsync(async ({ key }) => key !== 'error name', 'key is error'),
		);

		const output = await parseFormData(createFormData('key', 'valid'), {
			schema,
		});
		expect(output).toMatchObject({
			success: true,
			data: { key: 'valid' },
		});
	});

	test('should pass wrapped async union', async () => {
		const schema = objectAsync({
			union: optionalAsync(unionAsync([number(), literal('test')])),
		});

		const output1 = await parseFormData(createFormData('union', '30'), {
			schema,
		});
		expect(output1).toMatchObject({ success: true, data: { union: 30 } });

		const output2 = await parseFormData(createFormData('union', 'test'), {
			schema,
		});
		expect(output2).toMatchObject({
			success: true,
			data: { union: 'test' },
		});

		const output3 = await parseFormData(createFormData('union', ''), {
			schema,
		});
		expect(output3).toMatchObject({
			success: true,
			data: { union: undefined },
		});

		const errorOutput = await parseFormData(
			createFormData('union', 'non number'),
			{ schema },
		);
		expect(errorOutput).toMatchObject({
			error: {
				union: expect.anything(),
			},
		});
	});
});
