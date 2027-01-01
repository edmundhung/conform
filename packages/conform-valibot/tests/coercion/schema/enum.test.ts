import { enum_, object } from 'valibot';
import { describe, expect, test } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { createFormData } from '../../helpers/FormData';

enum Direction {
	Left = 'left',
	Right = 'right',
}

describe('enum_', () => {
	test('should pass only enum values', () => {
		const schema = object({ item: enum_(Direction) });

		const formData1 = createFormData('item', Direction.Left);
		const output1 = parseFormData(formData1, { schema });
		expect(output1).toMatchObject({
			success: true,
			data: { item: Direction.Left },
		});

		const formData2 = createFormData('item', Direction.Right);
		const output2 = parseFormData(formData2, { schema });
		expect(output2).toMatchObject({
			success: true,
			data: { item: Direction.Right },
		});

		const formData3 = createFormData('item', 'value_3');
		const output3 = parseFormData(formData3, { schema });
		expect(output3).toMatchObject({
			error: {
				item: expect.anything(),
			},
		});
	});
});
