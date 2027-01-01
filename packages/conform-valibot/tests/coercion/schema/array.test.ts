import { array, check, nullish, number, object, pipe, string } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('array', () => {
	test('should pass only arrays', () => {
		const schema = object({ select: array(string()) });
		const formData = createFormData('select', '1');
		const outputForNonArray = parseFormData(formData, { schema });

		expect(outputForNonArray).toMatchObject({
			success: true,
			data: { select: ['1'] },
		});

		formData.append('select', '2');
		formData.append('select', '3');
		const outputForArray = parseFormData(formData, { schema });

		expect(outputForArray).toMatchObject({
			success: true,
			data: { select: ['1', '2', '3'] },
		});

		const schema2 = object({ nest: array(object({ name: string() })) });
		const formData2 = createFormData('nest[0].name', 'test name');
		const output2 = parseFormData(formData2, { schema: schema2 });
		expect(output2).toMatchObject({
			success: true,
			data: { nest: [{ name: 'test name' }] },
		});

		const errorFormData = createFormData('nest[0].name', '');
		const errorOutput = parseFormData(errorFormData, { schema: schema2 });
		expect(errorOutput).toMatchObject({
			error: {
				'nest[0].name': expect.anything(),
			},
		});
	});

	test('should pass arrays with pipe', () => {
		const schema = object({
			select: pipe(
				array(string()),
				check((value) => value.length === 3, 'error in number of arrays'),
			),
		});
		const formData = createFormData('select', '1');
		formData.append('select', '2');
		formData.append('select', '3');

		const outputWithPipe = parseFormData(formData, {
			schema,
		});
		expect(outputWithPipe).toMatchObject({
			success: true,
			data: { select: ['1', '2', '3'] },
		});
	});

	test('should pass array with nullish', () => {
		const schema = object({
			age: nullish(array(number())),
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
			data: { age: [20] },
		});
		expect(
			parseFormData(createFormData('age', 'non number'), { schema }),
		).toMatchObject({
			error: { 'age[0]': expect.anything() },
		});
	});
});
