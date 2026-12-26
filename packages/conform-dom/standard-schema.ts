import type { FormError, StandardSchemaIssue } from './types';
import { formatPath } from './formdata';
import { isPlainObject } from './util';

/**
 * Formats Standard Schema issues into Conform's error format.
 *
 * Some schema libraries, like Yup, report array indexes as strings, e.g.
 * `['items', '0']`. Pass the submitted value to tell them apart from object
 * keys: a key made of digits is treated as an index unless the submitted value
 * at that point is a plain object or missing.
 *
 * **Example:**
 * ```js
 * formatIssues([{ path: ['items', '0'], message: 'Required' }], {
 *   items: [''],
 * }); // → { formErrors: null, fieldErrors: { 'items[0]': ['Required'] } }
 * ```
 */
export function formatIssues(
	issues: Readonly<StandardSchemaIssue[]>,
	payload?: unknown,
): FormError<string[]> {
	const error: FormError<string[]> = {
		formErrors: null,
		fieldErrors: {},
	};

	for (const issue of issues) {
		let value = payload;
		const segments =
			issue.path?.map((segment) => {
				const key =
					isPlainObject(segment) && 'key' in segment ? segment.key : segment;

				if (typeof key !== 'string' && typeof key !== 'number') {
					throw new Error(
						`Only string or numeric path segment schemes are supported. Received segment: ${String(
							key,
						)}`,
					);
				}

				const path =
					typeof key === 'string' &&
					value !== undefined &&
					!isPlainObject(value) &&
					/^\d+$/.test(key)
						? Number(key)
						: key;

				if (Array.isArray(value) || isPlainObject(value)) {
					value = Object.prototype.hasOwnProperty.call(value, path)
						? (value as Record<string | number, unknown>)[path]
						: undefined;
				} else if (typeof path !== 'number') {
					value = undefined;
				}
				// Otherwise the value is a single item of a list, e.g. `'a'` validated
				// as `[['a']]`, so it is kept for the next index

				return path;
			}) ?? [];
		const name = formatPath(segments ?? []);

		if (!name) {
			error.formErrors ??= [];
			error.formErrors.push(issue.message);
		} else {
			// Reads own keys only, so a name like `toString` doesn't pick up the built-in one
			const messages = Object.prototype.hasOwnProperty.call(
				error.fieldErrors,
				name,
			)
				? error.fieldErrors[name]
				: undefined;

			if (messages) {
				messages.push(issue.message);
			} else {
				error.fieldErrors[name] = [issue.message];
			}
		}
	}

	return error;
}
