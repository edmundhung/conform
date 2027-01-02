import type { FormError, ValidationAttributes } from '@conform-to/dom/future';
import { expectTypeOf, test } from 'vitest';
import { z } from 'zod';
import { object as miniObject, string as miniString } from 'zod/v4/mini';
import {
	coerceFormValue,
	coerceStructure,
	configureCoercion,
	formatResult,
	getConstraints,
	isSchema,
} from '@conform-to/zod';

const schema = z.object({
	age: z.number().optional(),
	subscribed: z.boolean(),
	publishedAt: z.date(),
});

const transformedSchema = z.object({
	age: z.string().transform((value) => Number(value)),
});

test('configureCoercion', () => {
	const custom = configureCoercion({
		type: {
			date(text) {
				return new Date(text);
			},
		},
	});
	const coerced = custom.coerceFormValue(transformedSchema);
	const structured = custom.coerceStructure(transformedSchema);

	expectTypeOf<z.output<typeof coerced>>().toEqualTypeOf<
		z.output<typeof transformedSchema>
	>();
	expectTypeOf<z.input<typeof coerced>>().toEqualTypeOf<
		z.input<typeof transformedSchema>
	>();
	expectTypeOf<z.output<typeof structured>>().toEqualTypeOf<
		z.input<typeof transformedSchema>
	>();
	expectTypeOf<z.input<typeof structured>>().toEqualTypeOf<
		z.input<typeof transformedSchema>
	>();
});

test('coerceFormValue', () => {
	const coerced = coerceFormValue(transformedSchema);

	expectTypeOf<z.output<typeof coerced>>().toEqualTypeOf<
		z.output<typeof transformedSchema>
	>();
	expectTypeOf<z.input<typeof coerced>>().toEqualTypeOf<
		z.input<typeof transformedSchema>
	>();
});

test('coerceStructure', () => {
	const structured = coerceStructure(transformedSchema);

	expectTypeOf<z.output<typeof structured>>().toEqualTypeOf<
		z.input<typeof transformedSchema>
	>();
	expectTypeOf<z.input<typeof structured>>().toEqualTypeOf<
		z.input<typeof transformedSchema>
	>();
});

test('formatResult', () => {
	const result = transformedSchema.safeParse({ age: '1' });
	const formatted = formatResult(result);
	const formattedWithCustomIssues = formatResult(result, {
		formatIssues(issues, name) {
			return {
				count: issues.length,
				name,
			};
		},
	});

	expectTypeOf(formatted).toEqualTypeOf<{
		error: FormError<string[]> | null;
		value: z.output<typeof transformedSchema> | undefined;
	}>();
	expectTypeOf(formattedWithCustomIssues).toEqualTypeOf<{
		error: FormError<{
			count: number;
			name: string;
		}> | null;
		value: z.output<typeof transformedSchema> | undefined;
	}>();
});

test('getConstraints', () => {
	expectTypeOf(getConstraints(schema)).toEqualTypeOf<
		Record<string, ValidationAttributes> | undefined
	>();
});

test('isSchema', () => {
	function configure<Schema>(
		guard: (schema: unknown) => schema is Schema,
	): (schema: Schema) => boolean {
		return (schema) => guard(schema);
	}

	const configured = configure(isSchema);

	expectTypeOf(configured(z.string())).toEqualTypeOf<boolean>();
	expectTypeOf(configured(miniString())).toEqualTypeOf<boolean>();
	expectTypeOf(configured(z.object({}))).toEqualTypeOf<boolean>();
	expectTypeOf(configured(miniObject({}))).toEqualTypeOf<boolean>();
});
