import { describe, test, expect } from 'vitest';
import { coerceFormValue } from '../../../coercion';
import { z } from 'zod/v3';
import { getResult } from '../../../../tests/helpers/zod';

describe('coercion', () => {
	describe('z.object', () => {
		test('should pass object', () => {
			const schema = z.object({
				a: z.object({
					text: z.string({
						required_error: 'required',
					}),
					flag: z
						.boolean({
							required_error: 'required',
						})
						.optional(),
				}),
				b: z
					.object({
						text: z.string({
							required_error: 'required',
						}),
						flag: z.boolean({
							required_error: 'required',
						}),
					})
					.optional(),
			});

			expect(getResult(coerceFormValue(schema).safeParse({}))).toEqual({
				success: false,
				error: {
					'a.text': ['required'],
				},
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						b: {
							text: '',
						},
					}),
				),
			).toEqual({
				success: false,
				error: {
					'a.text': ['required'],
					'b.text': ['required'],
					'b.flag': ['required'],
				},
			});
			expect(
				getResult(
					coerceFormValue(schema).safeParse({
						a: {
							text: 'foo',
						},
						b: {
							text: 'bar',
							flag: 'on',
						},
					}),
				),
			).toEqual({
				success: true,
				data: {
					a: {
						text: 'foo',
					},
					b: {
						text: 'bar',
						flag: true,
					},
				},
			});
		});

		test('should coerce the values of a catchall', () => {
			const schema = z.object({ name: z.string() }).catchall(z.number());

			expect(
				getResult(
					coerceFormValue(schema).safeParse({ name: 'test', a: '1', b: '2' }),
				),
			).toEqual({
				success: true,
				data: { name: 'test', a: 1, b: 2 },
			});
		});
	});
});
