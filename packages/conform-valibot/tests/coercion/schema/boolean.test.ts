import { boolean, object } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('boolean', () => {
	test('should pass only booleans', () => {
		const schema = object({ check: boolean() });
		const input1 = createFormData('check', 'on');
		const output1 = parseFormData(input1, { schema });
		expect(output1).toMatchObject({
			success: true,
			data: { check: true },
		});
		expect(
			parseFormData(createFormData('check', ''), { schema }),
		).toMatchObject({
			error: {
				check: expect.anything(),
			},
		});
	});
});
