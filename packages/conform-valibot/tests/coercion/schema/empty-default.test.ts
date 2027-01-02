import * as v from 'valibot';
import { describe, expect, test, vi } from 'vitest';
import { parseFormData } from '../../helpers/valibot';
import { configureCoercion } from '../../../coercion';
import { createFormData } from '../../helpers/FormData';

describe.each([
	['optional', v.optional],
	['nullish', v.nullish],
	['optionalAsync', v.optionalAsync],
	['nullishAsync', v.nullishAsync],
] as const)(
	'%s with an empty-string default',
	(
		_name,
		wrap: (
			inner: v.GenericSchema<string, string>,
			defaultValue: string | (() => string),
		) => v.GenericSchema | v.GenericSchemaAsync,
	) => {
		test.each([
			['literal', ''],
			['factory', () => ''],
		] as const)('should preserve a %s default', async (_kind, defaultValue) => {
			for (const inner of [
				v.string(),
				v.pipe(v.string(), v.trim(), v.maxLength(10)),
			]) {
				const schema = v.objectAsync({ notes: wrap(inner, defaultValue) });
				for (const formData of [new FormData(), createFormData('notes', '')]) {
					expect(await parseFormData(formData, { schema })).toMatchObject({
						success: true,
						data: { notes: '' },
					});
				}
				expect(
					await parseFormData(createFormData('notes', 'hello'), { schema }),
				).toMatchObject({ success: true, data: { notes: 'hello' } });
			}
		});

		test('should still apply inner transformations and validation', async () => {
			const schema = v.objectAsync({
				notes: wrap(v.pipe(v.string(), v.trim(), v.maxLength(10)), ''),
			});
			expect(
				await parseFormData(createFormData('notes', ' hello '), { schema }),
			).toMatchObject({ success: true, data: { notes: 'hello' } });
			expect(
				await parseFormData(createFormData('notes', 'too long a value'), {
					schema,
				}),
			).toMatchObject({ success: false, error: { notes: expect.any(Array) } });
			const required = v.objectAsync({
				notes: wrap(v.pipe(v.string(), v.minLength(1, 'Required')), ''),
			});
			expect(
				await parseFormData(new FormData(), { schema: required }),
			).toMatchObject({
				success: false,
				error: { notes: ['Required'] },
			});
		});

		test('should apply inner transformations to an empty-string default', async () => {
			const schema = v.objectAsync({
				notes: wrap(
					v.pipe(
						v.string(),
						v.transform((value) => (value === '' ? 'empty' : value)),
					),
					'',
				),
			});
			for (const formData of [new FormData(), createFormData('notes', '')]) {
				expect(await parseFormData(formData, { schema })).toMatchObject({
					success: true,
					data: { notes: 'empty' },
				});
			}
		});

		test('should resolve default factories only when needed', async () => {
			const defaultValue = vi.fn(() => '');
			const schema = v.objectAsync({ notes: wrap(v.string(), defaultValue) });
			expect(
				await parseFormData(createFormData('notes', 'hello'), { schema }),
			).toMatchObject({ success: true, data: { notes: 'hello' } });
			expect(defaultValue).not.toHaveBeenCalled();
			for (const value of ['default', '']) {
				defaultValue.mockReturnValue(value);
				expect(await parseFormData(new FormData(), { schema })).toMatchObject({
					success: true,
					data: { notes: value },
				});
			}
		});
	},
);

test('should preserve empty-string defaults in synchronous forms', () => {
	const schema = v.object({
		optional: v.optional(v.string(), ''),
		nullish: v.nullish(v.string(), ''),
	});
	for (const formData of [
		new FormData(),
		new URLSearchParams({ optional: '', nullish: '' }),
	]) {
		expect(parseFormData(formData, { schema })).toMatchObject({
			success: true,
			data: { optional: '', nullish: '' },
		});
	}
});

test('should preserve other default values', () => {
	const schema = v.object({
		text: v.optional(v.string(), 'default'),
		number: v.optional(v.number(), 0),
		boolean: v.optional(v.boolean(), false),
		array: v.optional(v.array(v.string()), []),
		nullable: v.nullish(v.nullable(v.string()), null),
	});
	for (const formData of [
		new FormData(),
		new URLSearchParams({
			text: '',
			number: '',
			boolean: '',
			array: '',
			nullable: '',
		}),
	]) {
		expect(parseFormData(formData, { schema })).toMatchObject({
			success: true,
			data: {
				text: 'default',
				number: 0,
				boolean: false,
				array: [],
				nullable: null,
			},
		});
	}
});

test.each([v.optionalAsync, v.nullishAsync])(
	'should preserve an async empty-string default',
	async (
		wrap: (
			inner: v.GenericSchemaAsync<string, string>,
			defaultValue: () => Promise<string>,
		) => v.GenericSchemaAsync,
	) => {
		const schema = v.objectAsync({
			notes: wrap(
				v.pipeAsync(v.string(), v.trim(), v.maxLength(10)),
				async () => '',
			),
		});
		for (const formData of [new FormData(), createFormData('notes', '')]) {
			expect(await parseFormData(formData, { schema })).toMatchObject({
				success: true,
				data: { notes: '' },
			});
		}
	},
);

test('should preserve empty-string defaults in undefinedable schemas', () => {
	const schema = v.object({
		notes: v.undefinedable(v.pipe(v.string(), v.trim()), ''),
	});
	expect(parseFormData(createFormData('notes', ''), { schema })).toMatchObject({
		success: true,
		data: { notes: '' },
	});
	expect(
		parseFormData(createFormData('notes', ' hello '), { schema }),
	).toMatchObject({ success: true, data: { notes: 'hello' } });
});

test.each([v.exactOptional, v.exactOptionalAsync])(
	'should reject empty input in exact optional schemas with non-empty defaults',
	async (
		wrap: (
			inner: v.GenericSchema<string, string>,
			defaultValue: string | (() => string),
		) => v.GenericSchema | v.GenericSchemaAsync,
	) => {
		for (const defaultValue of ['fallback', () => 'fallback']) {
			const schema = v.objectAsync({
				notes: wrap(v.string('Expected string'), defaultValue),
			});
			expect(await parseFormData(new FormData(), { schema })).toMatchObject({
				success: true,
				data: { notes: 'fallback' },
			});
			expect(
				await parseFormData(createFormData('notes', ''), { schema }),
			).toMatchObject({
				success: false,
				error: { notes: ['Expected string'] },
			});
			expect(
				await parseFormData(createFormData('notes', 'hello'), { schema }),
			).toMatchObject({ success: true, data: { notes: 'hello' } });
		}
	},
);

test.each([v.exactOptional, v.exactOptionalAsync])(
	'should preserve empty-string defaults in exact optional schemas',
	async (
		wrap: (
			inner: v.GenericSchema<string, string>,
			defaultValue: string | (() => string),
		) => v.GenericSchema | v.GenericSchemaAsync,
	) => {
		for (const defaultValue of ['', () => '']) {
			const schema = v.objectAsync({
				notes: wrap(v.pipe(v.string(), v.maxLength(10)), defaultValue),
			});
			for (const formData of [new FormData(), createFormData('notes', '')]) {
				expect(await parseFormData(formData, { schema })).toMatchObject({
					success: true,
					data: { notes: '' },
				});
			}
			expect(
				await parseFormData(createFormData('notes', 'hello'), { schema }),
			).toMatchObject({ success: true, data: { notes: 'hello' } });
		}
	},
);

describe.each([v.exactOptional, v.exactOptionalAsync])(
	'exact optional default coercion',
	(
		wrap: (
			inner: v.GenericSchema<string, string>,
			defaultValue: string | (() => string),
		) => v.GenericSchema | v.GenericSchemaAsync,
	) => {
		test.each(['stripEmptyString', 'customize'] as const)(
			'should apply configured %s coercion to nonempty values',
			async (method) => {
				const { coerceFormValue } = configureCoercion(
					method === 'stripEmptyString'
						? { stripEmptyString: (value) => value.trim() || undefined }
						: {
								customize: (type) =>
									type.type === 'string'
										? (value) =>
												typeof value === 'string' ? value.toUpperCase() : value
										: null,
							},
				);
				for (const defaultValue of ['', () => '']) {
					const schema = coerceFormValue(
						v.objectAsync({
							notes: wrap(v.string(), defaultValue),
						}),
					);
					expect(await v.parseAsync(schema, { notes: ' hello ' })).toEqual({
						notes: method === 'stripEmptyString' ? 'hello' : ' HELLO ',
					});
					expect(await v.parseAsync(schema, { notes: '' })).toEqual({
						notes: '',
					});
				}
			},
		);

		test('should resolve dynamic defaults only for empty values', async () => {
			const defaultValue = vi.fn(() => '');
			const schema = v.objectAsync({ notes: wrap(v.string(), defaultValue) });
			expect(
				await parseFormData(createFormData('notes', 'hello'), { schema }),
			).toMatchObject({ success: true, data: { notes: 'hello' } });
			expect(defaultValue).not.toHaveBeenCalled();
			for (const value of ['', 'fallback', '']) {
				defaultValue.mockReturnValue(value);
				const result = await parseFormData(createFormData('notes', ''), {
					schema,
				});
				expect(result).toMatchObject(
					value === ''
						? { success: true, data: { notes: '' } }
						: { success: false, error: { notes: expect.any(Array) } },
				);
			}
		});
	},
);

test('should resolve async exact optional defaults for empty values', async () => {
	const defaultValue = vi.fn(async () => '');
	const schema = v.objectAsync({
		notes: v.exactOptionalAsync(
			v.pipeAsync(v.string(), v.trim()),
			defaultValue,
		),
	});
	expect(
		await parseFormData(createFormData('notes', ' hello '), { schema }),
	).toMatchObject({ success: true, data: { notes: 'hello' } });
	expect(defaultValue).not.toHaveBeenCalled();
	for (const value of ['', 'fallback', '']) {
		defaultValue.mockResolvedValue(value);
		expect(await parseFormData(new FormData(), { schema })).toMatchObject({
			success: true,
			data: { notes: value },
		});
		expect(
			await parseFormData(createFormData('notes', ''), { schema }),
		).toMatchObject(
			value === ''
				? { success: true, data: { notes: '' } }
				: { success: false, error: { notes: expect.any(Array) } },
		);
	}
});
