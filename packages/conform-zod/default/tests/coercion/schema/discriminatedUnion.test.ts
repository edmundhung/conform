import { describe, test, expect } from 'vitest';
import { coerceFormValue } from '../../../coercion';
import { z } from 'zod';
import { getResult } from '../../../../tests/helpers/zod';

describe('coercion', () => {
	describe('z.discriminatedUnion', () => {
		test('should pass discriminatedUnion', () => {
			const schema = z.discriminatedUnion('type', [
				z.object({
					type: z.literal('a'),
					number: z.number(),
				}),
				z.object({
					type: z.literal('b'),
					boolean: z.boolean(),
				}),
			]);

			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						type: 'a',
						number: '1',
					}),
				),
			).toEqual({
				success: true,
				data: {
					type: 'a',
					number: 1,
				},
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						type: 'b',
						boolean: 'on',
					}),
				),
			).toEqual({
				success: true,
				data: {
					type: 'b',
					boolean: true,
				},
			});

			expect(getResult(coerceFormValue(schema).safeParse({}))).toEqual({
				success: false,
				error: {
					type: ["Invalid discriminator value. Expected 'a' | 'b'"],
				},
			});

			const nestedSchema = z.object({
				nest: schema,
			});
			expect(getResult(coerceFormValue(nestedSchema).safeParse({}))).toEqual({
				success: false,
				error: {
					'nest.type': ["Invalid discriminator value. Expected 'a' | 'b'"],
				},
			});
		});

		test('should coerce the discriminator', () => {
			const schema = z.object({
				rating: z.discriminatedUnion('score', [
					z.object({ score: z.literal(1), reason: z.string() }),
					z.object({ score: z.literal(2), public: z.boolean() }),
				]),
				consent: z.discriminatedUnion('agreed', [
					z.object({ agreed: z.literal(true), name: z.string() }),
					z.object({ agreed: z.literal(false).optional() }),
				]),
			});

			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						rating: { score: '1', reason: 'test' },
						consent: { agreed: 'on', name: 'test' },
					}),
				),
			).toEqual({
				success: true,
				data: {
					rating: { score: 1, reason: 'test' },
					consent: { agreed: true, name: 'test' },
				},
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						rating: { score: '2', public: 'on' },
						consent: {},
					}),
				),
			).toEqual({
				success: true,
				data: {
					rating: { score: 2, public: true },
					consent: {},
				},
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						rating: { score: '3' },
						consent: { agreed: 'off' },
					}),
				),
			).toEqual({
				success: false,
				error: {
					'rating.score': expect.any(Array),
					'consent.agreed': expect.any(Array),
				},
			});
		});

		test('should coerce the discriminator with the customized coercion', () => {
			const disabled = z.literal(1);
			const formatted = z.literal(1000);
			const schema = z.discriminatedUnion('amount', [
				z.object({ amount: disabled }),
				z.object({ amount: formatted.optional() }),
			]);
			const coerced = coerceFormValue(schema, {
				customize: (type) => {
					if (type === disabled) {
						return (value) => value;
					}

					if (type === formatted) {
						// Throws if it is called with anything but the form value
						return (value) => Number((value as string).replace(',', ''));
					}

					return null;
				},
			});

			expect(coerced.safeParse({ amount: '1' }).success).toBe(false);
			expect(getResult(coerced.safeParse({ amount: '1,000' }))).toEqual({
				success: true,
				data: { amount: 1000 },
			});
		});

		test('should not fail on a customized coercion of another option', () => {
			const id = z.literal(1);
			const schema = z.discriminatedUnion('type', [
				z.object({ type: id }),
				z.object({ type: z.literal(true) }),
			]);
			const customize = (type: unknown) =>
				type === id ? (value: unknown) => JSON.parse(value as string) : null;
			const coerced = coerceFormValue(schema, { customize });

			expect(getResult(coerced.safeParse({ type: 'on' }))).toEqual({
				success: true,
				data: { type: true },
			});
			expect(getResult(coerced.safeParse({ type: 'typo' }))).toEqual({
				success: false,
				error: { type: expect.any(Array) },
			});
		});
	});
});
