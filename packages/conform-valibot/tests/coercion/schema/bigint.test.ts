import { bigint, object } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

describe('bigint', () => {
	test('should pass only bigint', () => {
		const schema = object({ id: bigint() });
		const output = parseFormData(createFormData('id', '20'), { schema });

		expect(output).toMatchObject({ success: true, data: { id: 20n } });
		expect(parseFormData(createFormData('id', ''), { schema })).toMatchObject({
			error: { id: expect.anything() },
		});
		expect(
			parseFormData(createFormData('id', 'non bigint'), { schema }),
		).toMatchObject({
			error: { id: expect.anything() },
		});
	});
});
