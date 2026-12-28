import type { SafeParseReturnType, ZodIssue } from 'zod/v3';
import type { FormError } from '@conform-to/dom/future';
import { formatPath } from '@conform-to/dom/future';

/**
 * Transforms Zod validation results into Conform's error format.
 *
 * **Example:**
 * ```ts
 * const result = schema.safeParse(formData);
 * const { error, value } = formatResult(result);
 * ```
 */
export function formatResult<Output>(
	result: SafeParseReturnType<any, Output>,
): {
	error: FormError<string[]> | null;
	value: Output | undefined;
};
export function formatResult<Output, ErrorShape>(
	result: SafeParseReturnType<any, Output>,
	options: {
		/** Custom function to format validation issues for each field */
		formatIssues: (issue: ZodIssue[], name: string) => ErrorShape;
	},
): {
	error: FormError<ErrorShape> | null;
	value: Output | undefined;
};
export function formatResult<Output, Input, ErrorShape>(
	result: SafeParseReturnType<Input, Output>,
	options?: {
		formatIssues?: (issue: ZodIssue[], name: string) => ErrorShape;
	},
): {
	error: FormError<string[] | ErrorShape> | null;
	value: Output | undefined;
} {
	let error: FormError<string[] | ErrorShape> | null = null;
	let value: Output | undefined = undefined;

	if (!result.success) {
		const errorByName: Record<string, ZodIssue[]> = {};

		for (const issue of result.error.issues) {
			const name = formatPath(issue.path);

			// Reads own keys only, so a name like `toString` doesn't pick up the built-in one
			const issues = Object.prototype.hasOwnProperty.call(errorByName, name)
				? errorByName[name]
				: undefined;

			if (issues) {
				issues.push(issue);
			} else {
				errorByName[name] = [issue];
			}
		}

		const { '': formErrors = null, ...fieldErrors } = Object.entries(
			errorByName,
		).reduce<Record<string, string[] | ErrorShape>>(
			(result, [name, issues]) => {
				if (issues.length > 0) {
					result[name] = options?.formatIssues
						? options.formatIssues(issues, name)
						: issues.map((issue) => issue.message);
				}

				return result;
			},
			{},
		);

		error = {
			formErrors,
			fieldErrors,
		};
	} else {
		value = result.data;
	}

	return {
		error,
		value,
	};
}
