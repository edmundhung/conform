import type { ZodSafeParseResult, core } from 'zod/v4';
import type { FormError } from '@conform-to/dom/future';
import { appendPath } from '@conform-to/dom/future';

/**
 * Transforms Zod validation results into Conform's error format.
 *
 * **Example:**
 * ```ts
 * const result = schema.safeParse(formData);
 * const error = formatResult(result);
 * ```
 */
export function formatResult<Output>(
	result: ZodSafeParseResult<Output>,
): FormError<string[]> | null;
export function formatResult<Output, ErrorShape = string[]>(
	result: ZodSafeParseResult<Output>,
	options: {
		/** @deprecated This option will be removed in the next minor release, when the parsed value will always be included. */
		includeValue: true;
		/** Custom function to format validation issues for each field */
		formatIssues: (issue: core.$ZodIssue[], name: string) => ErrorShape;
	},
): {
	error: FormError<ErrorShape> | null;
	value: Output | undefined;
};
export function formatResult<Output>(
	result: ZodSafeParseResult<Output>,
	options: {
		/** @deprecated This option will be removed in the next minor release, when the parsed value will always be included. */
		includeValue: true;
		formatIssues?: undefined;
	},
): {
	error: FormError<string[]> | null;
	value: Output | undefined;
};
export function formatResult<Output, ErrorShape = string[]>(
	result: ZodSafeParseResult<Output>,
	options: {
		/** @deprecated This option will be removed in the next minor release, when the parsed value will always be included. */
		includeValue?: false;
		formatIssues: (issue: core.$ZodIssue[], name: string) => ErrorShape;
	},
): FormError<ErrorShape> | null;
export function formatResult<Output, ErrorShape = string[]>(
	result: ZodSafeParseResult<Output>,
	options?: {
		includeValue?: boolean;
		formatIssues?: (issue: core.$ZodIssue[], name: string) => ErrorShape;
	},
):
	| FormError<string[] | ErrorShape>
	| null
	| {
			error: FormError<string[] | ErrorShape> | null;
			value: Output | undefined;
	  } {
	let error: FormError<string[] | ErrorShape> | null = null;
	let value: Output | undefined = undefined;

	if (!result.success) {
		const errorByName: Record<string, core.$ZodIssue[]> = {};

		for (const issue of result.error.issues) {
			const name = issue.path.reduce<string>((name, segment) => {
				if (typeof segment === 'symbol') {
					throw new Error(
						'Symbol path segments are not supported. Received segment: ' +
							segment.toString(),
					);
				}

				return appendPath(name, segment);
			}, '');

			// `__proto__` can't be a field name, and setting it would change the
			// prototype instead of adding an entry, so the issue would be lost
			if (name === '__proto__') {
				throw new Error('Issues at "__proto__" are not supported');
			}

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

	if (!options?.includeValue) {
		return error;
	}

	return {
		error,
		value,
	};
}
