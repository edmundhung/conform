import { date, object } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('date', () => {
	test('should pass only dates', () => {
		const schema = object({ birthday: date() });
		const output = parseFormData(createFormData('birthday', '2023-11-19'), {
			schema,
		});
		expect(output).toMatchObject({
			success: true,
			data: { birthday: new Date('2023-11-19') },
		});

		expect(
			parseFormData(createFormData('birthday', 'non date'), { schema }),
		).toMatchObject({
			error: {
				birthday: expect.anything(),
			},
		});
	});
});
