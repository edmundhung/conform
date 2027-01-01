import { empty, fallback, object, pipe, string } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('fallback', () => {
	test('should pass with fallback', () => {
		const schema = object({
			key: fallback(pipe(string(), empty()), 'fallback value'),
		});
		const input = createFormData('key', 'value');
		const output = parseFormData(input, { schema });
		expect(output).toMatchObject({
			success: true,
			data: { key: 'fallback value' },
		});
	});
});
