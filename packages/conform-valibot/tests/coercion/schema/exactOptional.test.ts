import { exactOptional, number, object, string } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('exactOptional', () => {
	test('should pass only exactOptional', () => {
		const schema = object({ name: string(), age: exactOptional(number()) });
		const formData1 = createFormData('name', 'Jane');
		expect(parseFormData(formData1, { schema })).toMatchObject({
			success: true,
			data: { name: 'Jane' },
		});

		formData1.append('age', '20');
		expect(parseFormData(formData1, { schema })).toMatchObject({
			success: true,
			data: { name: 'Jane', age: 20 },
		});

		const formData2 = createFormData('name', 'Jane');
		formData2.append('age', 'abc');
		expect(parseFormData(formData2, { schema })).toMatchObject({
			error: { age: expect.anything() },
		});
	});
});
