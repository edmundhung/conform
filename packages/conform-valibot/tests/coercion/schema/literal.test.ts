import { object, literal } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('literal', () => {
	test('should pass only literals', () => {
		const schema = object({ name: literal('Jane') });

		const output = parseFormData(createFormData('name', 'Jane'), { schema });

		expect(output).toMatchObject({
			success: true,
			data: { name: 'Jane' },
		});
		expect(parseFormData(createFormData('name', ''), { schema })).toMatchObject(
			{
				error: { name: expect.anything() },
			},
		);

		const numberSchema = object({ age: literal(0) });
		const numberOutput = parseFormData(createFormData('age', '0'), {
			schema: numberSchema,
		});
		expect(numberOutput).toMatchObject({
			success: true,
			data: { age: 0 },
		});
		expect(
			parseFormData(createFormData('age', '1'), { schema: numberSchema }),
		).toMatchObject({
			error: { age: expect.anything() },
		});

		const booleanSchema = object({ check: literal(true) });
		const booleanOutput = parseFormData(createFormData('check', 'on'), {
			schema: booleanSchema,
		});
		expect(booleanOutput).toMatchObject({
			success: true,
			data: { check: true },
		});
		expect(
			parseFormData(createFormData('check', ''), { schema: booleanSchema }),
		).toMatchObject({
			error: { check: expect.anything() },
		});

		const bigintSchema = object({ big: literal(BigInt(0)) });
		const bigintOutput = parseFormData(createFormData('big', '0'), {
			schema: bigintSchema,
		});
		expect(bigintOutput).toMatchObject({
			success: true,
			data: { big: BigInt(0) },
		});
		expect(
			parseFormData(createFormData('big', '1'), { schema: bigintSchema }),
		).toMatchObject({
			error: { big: expect.anything() },
		});
	});
});
