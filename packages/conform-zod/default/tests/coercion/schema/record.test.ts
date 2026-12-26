import { describe, test, expect } from 'vitest';
import { coerceFormValue } from '../../../coercion';
import { z } from 'zod';
import { getResult } from '../../../../tests/helpers/zod';

describe('coercion', () => {
	describe('z.record', () => {
		test('should coerce the values', () => {
			const schema = z.object({
				scores: z.record(z.string(), z.number()),
				flags: z.record(z.string(), z.object({ enabled: z.boolean() })),
			});

			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						scores: { a: '1', b: '2' },
						flags: { a: { enabled: 'on' } },
					}),
				),
			).toEqual({
				success: true,
				data: {
					scores: { a: 1, b: 2 },
					flags: { a: { enabled: true } },
				},
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						scores: { a: '1', b: 'invalid' },
						flags: {},
					}),
				),
			).toEqual({
				success: false,
				error: {
					'scores.b': expect.any(Array),
				},
			});
		});
	});
});
