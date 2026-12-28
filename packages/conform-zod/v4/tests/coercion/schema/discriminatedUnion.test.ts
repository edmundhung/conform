import { describe, test, expect } from 'vitest';
import {
	coerceFormValue,
	coerceStructure,
	configureCoercion,
} from '../../../coercion';
import { z } from 'zod-v4';
import {
	discriminatedUnion,
	object,
	literal,
	number,
	boolean,
	extend,
	array,
	string,
} from 'zod-v4/mini';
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
			const schemaWithMini = discriminatedUnion('type', [
				object({
					type: literal('a'),
					number: number(),
				}),
				object({
					type: literal('b'),
					boolean: boolean(),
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
					coerceFormValue(schemaWithMini).safeParse({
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
			expect(
				getResult(
					coerceFormValue(schemaWithMini).safeParse({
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
					type: ['Invalid input'],
				},
			});
			expect(getResult(coerceFormValue(schemaWithMini).safeParse({}))).toEqual({
				success: false,
				error: {
					type: ['Invalid input'],
				},
			});

			const nestedSchema = z.object({
				nest: schema,
			});
			const nestedSchemaWithMini = object({
				nest: schemaWithMini,
			});
			expect(getResult(coerceFormValue(nestedSchema).safeParse({}))).toEqual({
				success: false,
				error: {
					'nest.type': ['Invalid input'],
				},
			});
			expect(
				getResult(coerceFormValue(nestedSchemaWithMini).safeParse({})),
			).toEqual({
				success: false,
				error: {
					'nest.type': ['Invalid input'],
				},
			});
		});

		test('should pass composed discriminatedUnion', () => {
			const base = z.object({
				status: z.literal('failed'),
				message: z.string(),
			});
			const schema = z.discriminatedUnion('status', [
				z.object({ status: z.literal('success'), data: z.string() }),
				z.discriminatedUnion('code', [
					base.extend({ code: z.literal(400) }),
					base.extend({ code: z.literal(401) }),
					base.extend({ code: z.literal(500) }),
				]),
			]);

			const baseWithMini = object({
				status: literal('failed'),
				message: z.string(),
			});
			const schemaWithMini = discriminatedUnion('status', [
				object({ status: literal('success'), data: z.string() }),
				discriminatedUnion('code', [
					extend(baseWithMini, { code: literal(400) }),
					extend(baseWithMini, { code: literal(401) }),
					extend(baseWithMini, { code: literal(500) }),
				]),
			]);

			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						status: 'success',
						data: 'test',
					}),
				),
			).toEqual({
				success: true,
				data: {
					status: 'success',
					data: 'test',
				},
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						status: 'failed',
						message: 'error',
						code: 400,
					}),
				),
			).toEqual({
				success: true,
				data: {
					status: 'failed',
					message: 'error',
					code: 400,
				},
			});
			expect(
				getResult(coerceFormValue(schema).safeParse({ status: 'none' })),
			).toEqual({
				success: false,
				error: {
					status: ['Invalid input'],
				},
			});

			expect(
				getResult(
					coerceFormValue(schemaWithMini).safeParse({
						status: 'success',
						data: 'test',
					}),
				),
			).toEqual({
				success: true,
				data: {
					status: 'success',
					data: 'test',
				},
			});
			expect(
				getResult(
					coerceFormValue(schemaWithMini).safeParse({
						status: 'failed',
						message: 'error',
						code: 400,
					}),
				),
			).toEqual({
				success: true,
				data: {
					status: 'failed',
					message: 'error',
					code: 400,
				},
			});
			expect(
				getResult(
					coerceFormValue(schemaWithMini).safeParse({ status: 'none' }),
				),
			).toEqual({
				success: false,
				error: {
					status: ['Invalid input'],
				},
			});
		});

		test('should materialize missing array and object fields in members', () => {
			const schema = z.discriminatedUnion('type', [
				z.object({
					type: z.literal('a'),
					items: z.array(z.string()),
					nested: z.object({
						value: z.string().optional(),
					}),
				}),
				z.object({
					type: z.literal('b'),
					enabled: z.boolean(),
				}),
			]);
			const schemaWithMini = discriminatedUnion('type', [
				object({
					type: literal('a'),
					items: array(string()),
					nested: object({
						value: z.string().optional(),
					}),
				}),
				object({
					type: literal('b'),
					enabled: boolean(),
				}),
			]);

			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						type: 'a',
					}),
				),
			).toEqual({
				success: true,
				data: {
					type: 'a',
					items: [],
					nested: {},
				},
			});
			expect(
				getResult(
					coerceFormValue(schemaWithMini).safeParse({
						type: 'a',
					}),
				),
			).toEqual({
				success: true,
				data: {
					type: 'a',
					items: [],
					nested: {},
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

		test('should coerce the discriminator of a composed discriminatedUnion', () => {
			const schema = z.discriminatedUnion('status', [
				z.object({ status: z.literal('success') }),
				z.discriminatedUnion('code', [
					z.object({ status: z.literal('failed'), code: z.literal(400) }),
					z.object({ status: z.literal('failed'), code: z.literal(500) }),
				]),
			]);

			expect(
				getResult(
					coerceFormValue(schema).safeParse({ status: 'failed', code: '500' }),
				),
			).toEqual({
				success: true,
				data: { status: 'failed', code: 500 },
			});
		});

		test('should coerce a discriminator value repeated with another coercion', () => {
			const strict = z.literal(1);
			const a = z.object({ kind: z.literal(1), code: z.literal('a') });
			const b = z.object({ kind: strict, code: z.literal('b') });
			const { coerceFormValue } = configureCoercion({
				customize: (type) => (type === strict ? (value) => value : null),
			});

			for (const options of [[a, b] as const, [b, a] as const]) {
				const schema = coerceFormValue(
					z.discriminatedUnion('kind', [
						z.object({ kind: z.literal(0) }),
						z.discriminatedUnion('code', options),
					]),
				);

				expect(getResult(schema.safeParse({ kind: '1', code: 'a' }))).toEqual({
					success: true,
					data: { kind: 1, code: 'a' },
				});
				expect(schema.safeParse({ kind: '1', code: 'b' }).success).toBe(false);
			}
		});

		test('should coerce the discriminator without validation', () => {
			const schema = z.discriminatedUnion('score', [
				z.object({ score: z.literal(1), total: z.number().min(10) }),
				z.object({ score: z.literal(2) }),
			]);

			expect(coerceStructure(schema).parse({ score: '1', total: '3' })).toEqual(
				{ score: 1, total: 3 },
			);
		});

		test('should not match an invalid discriminator without validation', () => {
			const schema = z.discriminatedUnion('type', [
				z.object({ type: z.literal('a').optional() }),
				z.object({ type: z.literal(false) }),
				z.object({ type: z.literal(BigInt(0)) }),
				z.object({ type: z.literal(1), total: z.number() }),
				z.object({ type: z.literal(true) }),
			]);

			expect(coerceStructure(schema).safeParse({ type: 'typo' }).success).toBe(
				false,
			);
			expect(coerceStructure(schema).parse({ type: '1', total: '3' })).toEqual({
				type: 1,
				total: 3,
			});

			// Empty values are only stripped for validation
			const { coerceStructure: coerceTrimmed } = configureCoercion({
				stripEmptyString: (value) => value.trim() || undefined,
			});

			expect(coerceTrimmed(schema).safeParse({ type: ' a ' }).success).toBe(
				false,
			);
			expect(coerceTrimmed(schema).safeParse({ type: ' on ' }).success).toBe(
				false,
			);
		});

		test('should coerce the discriminator with the customized coercion', () => {
			const disabled = z.literal(1);
			const formatted = z.literal(1000);
			const schema = z.discriminatedUnion('amount', [
				z.object({ amount: disabled }),
				z.object({ amount: formatted.optional() }),
			]);
			const coerced = configureCoercion({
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
			}).coerceFormValue(schema);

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
			const coerced = configureCoercion({ customize }).coerceFormValue(schema);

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
