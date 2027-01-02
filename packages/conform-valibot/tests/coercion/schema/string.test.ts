import { object, string } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('string', () => {
	test('should pass only strings', () => {
		const schema = object({ name: string() });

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
	});
});
