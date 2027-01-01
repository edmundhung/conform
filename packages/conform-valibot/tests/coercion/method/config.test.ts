import { config, empty, object, pipe, string } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('config', () => {
	test('should fail with message', () => {
		const schema = object({
			key: config(pipe(string(), empty()), { message: 'wrong value' }),
		});
		const input = createFormData('key', 'value');
		const output = parseFormData(input, { schema });
		expect(output).toMatchObject({
			success: false,
			error: { key: ['wrong value'] },
		});
	});
});
