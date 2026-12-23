import { describe, test, expect } from 'vitest';
import { coerceFormValue, coerceStructure } from '../../../coercion';
import { z } from 'zod-v4';
import { getResult } from '../../../../tests/helpers/zod';

describe('coercion', () => {
	describe('z.tuple', () => {
		test('should coerce fixed and rest items', () => {
			const schema = z.object({
				scores: z.tuple([z.string(), z.boolean()]).rest(z.number()),
			});

			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						scores: ['test', 'on', '1', '2'],
					}),
				),
			).toEqual({
				success: true,
				data: { scores: ['test', true, 1, 2] },
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						scores: ['test', 'on', '1', 'invalid'],
					}),
				),
			).toEqual({
				success: false,
				error: {
					'scores[3]': expect.any(Array),
				},
			});
		});

		test('should not accept extra items without rest', () => {
			const schema = z.object({ pair: z.tuple([z.string(), z.number()]) });

			expect(
				coerceFormValue(schema).safeParse({ pair: ['test', '1', '2'] }).success,
			).toBe(false);
		});

		test('should coerce rest items without validation', () => {
			const schema = z.object({
				scores: z.tuple([z.string()]).rest(z.number().min(10)),
			});

			expect(coerceStructure(schema).parse({ scores: ['test', '1'] })).toEqual({
				scores: ['test', 1],
			});
		});
	});
});
