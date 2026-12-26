import type { FormError } from '@conform-to/dom/future';
import { ValidationError } from 'yup';

/**
 * Collects the errors of each failed test. With `abortEarly: false`, they are
 * listed in `inner`. Otherwise the thrown error is the only one.
 */
function getIssues(error: ValidationError): ValidationError[] {
	return error.inner.length > 0 ? error.inner.flatMap(getIssues) : [error];
}

/**
 * Converts a Yup path to a field name. Yup uses the same syntax as Conform
 * (e.g. `items[0].name`), except that keys with a dot are quoted, e.g.
 * `items["a.b"]`. Before Yup 1.4, indexes of nested lists are quoted too,
 * e.g. `items[0].tags["1"]`.
 */
function getName(path: string | undefined): string {
	if (!path) {
		return '';
	}

	return path.replace(/\["([^"]*)"\]/g, (_, key: string, offset: number) => {
		if (/^\d+$/.test(key)) {
			return `[${key}]`;
		}

		return offset === 0 ? key : `.${key}`;
	});
}

/**
 * Transforms the error thrown by Yup's `validate()` or `validateSync()` into
 * Conform's error format. Any other error is re-thrown.
 *
 * **Example:**
 * ```ts
 * try {
 *   const value = schema.validateSync(payload, { abortEarly: false });
 * } catch (error) {
 *   const formError = formatResult(error);
 * }
 * ```
 */
export function formatResult(error: unknown): FormError<string[]>;
export function formatResult<ErrorShape>(
	error: unknown,
	options: {
		/** Custom function to format the validation errors for each field */
		formatIssues: (issues: ValidationError[], name: string) => ErrorShape;
	},
): FormError<ErrorShape>;
export function formatResult<ErrorShape>(
	error: unknown,
	options?: {
		formatIssues?: (issues: ValidationError[], name: string) => ErrorShape;
	},
): FormError<string[] | ErrorShape> {
	// Checks the error's name and shape instead of its class, so errors from
	// another copy of Yup are recognized too
	if (
		!ValidationError.isError(error) ||
		!Array.isArray(error.inner) ||
		!Array.isArray(error.errors)
	) {
		throw error;
	}

	const issuesByName = new Map<string, ValidationError[]>();

	for (const issue of getIssues(error)) {
		const name = getName(issue.path);
		const issues = issuesByName.get(name);

		if (issues) {
			issues.push(issue);
		} else {
			issuesByName.set(name, [issue]);
		}
	}

	const result: FormError<string[] | ErrorShape> = {
		formErrors: null,
		fieldErrors: {},
	};

	for (const [name, issues] of issuesByName) {
		const formatted = options?.formatIssues
			? options.formatIssues(issues, name)
			: issues.flatMap((issue) => issue.errors);

		if (name === '') {
			result.formErrors = formatted;
		} else {
			// `__proto__` can't be a field name, and setting it would change the
			// prototype instead of adding an entry, so the issue would be lost
			if (name === '__proto__') {
				throw new Error('Issues at "__proto__" are not supported');
			}

			result.fieldErrors[name] = formatted;
		}
	}

	return result;
}
