import { exactOptionalAsync, number, objectAsync, string } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('exactOptionalAsync', () => {
	test('should pass only exactOptional', async () => {
		const schema = objectAsync({
			name: string(),
			age: exactOptionalAsync(number()),
		});
		const formData1 = createFormData('name', 'Jane');
		expect(await parseFormData(formData1, { schema })).toMatchObject({
			success: true,
			data: { name: 'Jane' },
		});

		formData1.append('age', '20');
		expect(await parseFormData(formData1, { schema })).toMatchObject({
			success: true,
			data: { name: 'Jane', age: 20 },
		});

		const formData2 = createFormData('name', 'Jane');
		formData2.append('age', 'abc');
		expect(await parseFormData(formData2, { schema })).toMatchObject({
			error: { age: expect.anything() },
		});
	});
});
