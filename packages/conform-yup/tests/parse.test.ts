import * as yup from 'yup';
import { expect, test } from 'vitest';
import { parseWithYup } from '../index';

test('parseWithYup reports a Yup error thrown without nested errors', () => {
	const schema = yup.object({
		text: yup.string().transform(() => {
			throw new yup.ValidationError('invalid', 'abc', 'text');
		}),
	});
	const formData = new FormData();

	formData.append('text', 'abc');

	expect(parseWithYup(formData, { schema })).toEqual({
		status: 'error',
		payload: { text: 'abc' },
		error: { text: ['invalid'] },
		reply: expect.any(Function),
	});
});
