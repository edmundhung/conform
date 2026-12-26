import {
	type Intent,
	type ParseSubmissionOptions,
	type Submission,
	parse,
} from '@conform-to/dom';
import * as yup from 'yup';

export type { Submission, SubmissionResult } from '@conform-to/dom';
export { getYupConstraint } from './constraint';

export function parseWithYup<Schema extends yup.AnyObjectSchema>(
	payload: FormData | URLSearchParams,
	config: {
		schema: Schema | ((intent: Intent | null) => Schema);
		async?: false;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Submission<yup.InferType<Schema>, string[]>;
export function parseWithYup<Schema extends yup.AnyObjectSchema>(
	payload: FormData | URLSearchParams,
	config: {
		schema: Schema | ((intent: Intent | null) => Schema);
		async: true;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Promise<Submission<yup.InferType<Schema>, string[]>>;
export function parseWithYup<Schema extends yup.AnyObjectSchema>(
	payload: FormData | URLSearchParams,
	config: {
		schema: Schema | ((intent: Intent | null) => Schema);
		async?: boolean;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
):
	| Submission<yup.InferType<Schema>, string[]>
	| Promise<Submission<yup.InferType<Schema>, string[]>> {
	return parse<Submission<yup.InferType<Schema>>, string[]>(payload, {
		allowMissingItems: config.allowMissingItems,
		resolve(payload, intent) {
			const schema =
				typeof config.schema === 'function'
					? config.schema(intent)
					: config.schema;
			const resolveData = (value: yup.InferType<Schema>) => ({ value });
			const resolveError = (error: unknown) => {
				// An error from another copy of Yup fails `instanceof`, so it is
				// recognized by its name and shape instead. With `abortEarly: false`,
				// Yup lists every failed test in `inner`.
				if (
					error instanceof yup.ValidationError ||
					(yup.ValidationError.isError(error) &&
						Array.isArray(error.inner) &&
						error.inner.length > 0 &&
						error.inner.every((e) => yup.ValidationError.isError(e)))
				) {
					// A Yup error thrown directly, e.g. from a transform, is the only issue
					const issues = error.inner.length > 0 ? error.inner : [error];

					return {
						error: issues.reduce<Record<string, string[]>>((result, e) => {
							const name = e.path ?? '';

							// Reads own keys only, so a name like `toString` doesn't pick up the built-in one
							const messages = Object.prototype.hasOwnProperty.call(
								result,
								name,
							)
								? result[name]
								: undefined;

							result[name] = [...(messages ?? []), e.message];

							return result;
						}, {}),
					};
				}

				throw error;
			};

			if (!config.async) {
				try {
					const data = schema.validateSync(payload, {
						abortEarly: false,
					});

					return resolveData(data);
				} catch (error) {
					return resolveError(error);
				}
			}

			return schema
				.validate(payload, { abortEarly: false })
				.then(resolveData)
				.catch(resolveError);
		},
	});
}
