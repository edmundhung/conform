import { number, object } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('number', () => {
	test('should pass only numbers', () => {
		const schema = object({ age: number() });
		const output = parseFormData(createFormData('age', '20'), { schema });

		expect(output).toMatchObject({ success: true, data: { age: 20 } });
		expect(parseFormData(createFormData('age', ''), { schema })).toMatchObject({
			error: { age: expect.anything() },
		});
		expect(
			parseFormData(createFormData('age', 'non number'), { schema }),
		).toMatchObject({
			error: { age: expect.anything() },
		});
	});
});
