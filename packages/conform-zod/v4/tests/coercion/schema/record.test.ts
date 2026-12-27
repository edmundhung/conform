import { describe, test, expect } from 'vitest';
import { coerceFormValue, coerceStructure } from '../../../coercion';
import { z } from 'zod-v4';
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

		test('should coerce the values without validation', () => {
			const schema = z.object({
				scores: z.record(z.string(), z.number().min(10)),
			});

			expect(coerceStructure(schema).parse({ scores: { a: '1' } })).toEqual({
				scores: { a: 1 },
			});
		});

		test('should keep the catchall of an object without validation', () => {
			const schema = z.object({
				tags: z.record(z.string(), z.object({}).catchall(z.string())),
				scores: z.record(z.string(), z.object({}).catchall(z.number().min(10))),
			});

			expect(
				coerceStructure(schema).parse({
					tags: { a: { label: 'text' } },
					scores: { a: { total: '1' } },
				}),
			).toEqual({
				tags: { a: { label: 'text' } },
				scores: { a: { total: 1 } },
			});
		});

		test('should keep the catchall of a discriminatedUnion without validation', () => {
			const schema = z.discriminatedUnion('type', [
				z.object({ type: z.literal('a') }).catchall(z.number()),
				z.strictObject({ type: z.literal('b') }),
			]);

			expect(coerceStructure(schema).parse({ type: 'a', extra: '1' })).toEqual({
				type: 'a',
				extra: 1,
			});
			expect(coerceStructure(schema).parse({ type: 'b', extra: '1' })).toEqual({
				type: 'b',
			});
		});

		test('should skip the refinements without validation', () => {
			const item = z.object({ n: z.number() }).refine((value) => value.n > 9);
			const schema = z.object({
				catchall: z.object({}).catchall(item),
				record: z
					.record(z.string(), item)
					.refine((value) => Object.keys(value).length > 1),
				union: z.discriminatedUnion('type', [
					z.object({ type: z.literal('a') }).refine(() => false),
				]),
			});

			expect(
				coerceStructure(schema).parse({
					catchall: { a: { n: '1' } },
					record: { a: { n: '1' } },
					union: { type: 'a' },
				}),
			).toEqual({
				catchall: { a: { n: 1 } },
				record: { a: { n: 1 } },
				union: { type: 'a' },
			});
		});
	});
});
