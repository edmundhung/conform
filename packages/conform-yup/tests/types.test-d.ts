import type {
	Submission as DomSubmission,
	SubmissionResult as DomSubmissionResult,
} from '@conform-to/dom';
import type { FormError, ValidationAttributes } from '@conform-to/dom/future';
import type { Submission, SubmissionResult } from '@conform-to/yup';
import {
	coerceFormValue,
	coerceStructure,
	configureCoercion,
	formatResult,
	getConstraints,
	isSchema,
} from '@conform-to/yup/future';
import { expectTypeOf, test } from 'vitest';
import * as yup from 'yup';

test('submission types', () => {
	type Schema = { name: string };

	expectTypeOf<Submission<Schema>>().toEqualTypeOf<DomSubmission<Schema>>();
	expectTypeOf<SubmissionResult>().toEqualTypeOf<DomSubmissionResult>();
});

test('future: coercion keeps the schema type', () => {
	const schema = yup.object({
		age: yup.number().required(),
		tags: yup.array(yup.string().required()),
	});

	expectTypeOf(coerceFormValue(schema)).toEqualTypeOf<typeof schema>();
	expectTypeOf(coerceStructure(schema)).toEqualTypeOf<typeof schema>();
	expectTypeOf(configureCoercion().coerceFormValue(schema)).toEqualTypeOf<
		typeof schema
	>();
	expectTypeOf<
		yup.InferType<ReturnType<typeof coerceFormValue<typeof schema>>>
	>().toEqualTypeOf<{ age: number; tags?: string[] | undefined }>();
});

test('future: formatResult', () => {
	const error: unknown = new yup.ValidationError('invalid');

	expectTypeOf(formatResult(error)).toEqualTypeOf<FormError<string[]>>();
	expectTypeOf(
		formatResult(error, {
			formatIssues(issues, name) {
				expectTypeOf(issues).toEqualTypeOf<yup.ValidationError[]>();
				expectTypeOf(name).toEqualTypeOf<string>();

				return issues.length;
			},
		}),
	).toEqualTypeOf<FormError<number>>();
});

test('future: isSchema and getConstraints', () => {
	const value: unknown = yup.string();

	if (isSchema(value)) {
		expectTypeOf(value).toEqualTypeOf<yup.ISchema<any, any>>();
	}

	expectTypeOf(getConstraints(value)).toEqualTypeOf<
		Record<string, ValidationAttributes> | undefined
	>();
});
