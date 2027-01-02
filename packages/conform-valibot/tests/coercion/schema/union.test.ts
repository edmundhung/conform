import {
	check,
	date,
	nullish,
	number,
	object,
	pipe,
	undefined_,
	union,
} from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('union', () => {
	test('should pass only union values', () => {
		const schema = object({ age: union([number(), undefined_()]) });
		const output1 = parseFormData(createFormData('age', '30'), { schema });
		expect(output1).toMatchObject({ success: true, data: { age: 30 } });

		const output2 = parseFormData(createFormData('age', ''), { schema });
		expect(output2).toMatchObject({
			success: true,
			data: { age: undefined },
		});

		expect(
			parseFormData(createFormData('age', 'non number'), { schema }),
		).toMatchObject({
			error: {
				age: expect.anything(),
			},
		});
	});

	test('should pass only union values with pipe', () => {
		const schema = object({
			age: pipe(
				union([number(), undefined_()]),
				check(
					(value) => value == null || value > 0,
					'age must be greater than 0',
				),
			),
		});

		const output1 = parseFormData(createFormData('age', '30'), { schema });
		expect(output1).toMatchObject({ success: true, data: { age: 30 } });

		const output2 = parseFormData(createFormData('age', ''), { schema });
		expect(output2).toMatchObject({
			success: true,
			data: { age: undefined },
		});

		const errorOutput1 = parseFormData(createFormData('age', 'non number'), {
			schema,
		});
		expect(errorOutput1).toMatchObject({
			error: {
				age: expect.anything(),
			},
		});

		const errorOutput2 = parseFormData(createFormData('age', '0'), {
			schema,
		});
		expect(errorOutput2).toMatchObject({
			error: { age: expect.anything() },
		});
	});

	test('should pass union with nullish', () => {
		const schema = object({
			age: nullish(union([number(), date()])),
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
});
