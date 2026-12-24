import type {
	GenericSchema,
	GenericSchemaAsync,
	InferIssue,
	InferOutput,
	SafeParseResult,
} from 'valibot';
import { appendPath, type FormError } from '@conform-to/dom/future';

export function formatResult<Schema extends GenericSchema | GenericSchemaAsync>(
	result: SafeParseResult<Schema>,
): FormError<string[]> | null;
export function formatResult<
	Schema extends GenericSchema | GenericSchemaAsync,
	ErrorShape = string[],
>(
	result: SafeParseResult<Schema>,
	options: {
		/** @deprecated This option will be removed in the next minor release, when the parsed value will always be included. */
		includeValue: true;
		/** Custom function to format validation issues for each field */
		formatIssues: (issues: InferIssue<Schema>[], name: string) => ErrorShape;
	},
): {
	error: FormError<ErrorShape> | null;
	value: InferOutput<Schema> | undefined;
};
export function formatResult<Schema extends GenericSchema | GenericSchemaAsync>(
	result: SafeParseResult<Schema>,
	options: {
		/** @deprecated This option will be removed in the next minor release, when the parsed value will always be included. */
		includeValue: true;
		formatIssues?: undefined;
	},
): {
	error: FormError<string[]> | null;
	value: InferOutput<Schema> | undefined;
};
export function formatResult<
	Schema extends GenericSchema | GenericSchemaAsync,
	ErrorShape = string[],
>(
	result: SafeParseResult<Schema>,
	options: {
		/** @deprecated This option will be removed in the next minor release, when the parsed value will always be included. */
		includeValue?: false;
		formatIssues: (issues: InferIssue<Schema>[], name: string) => ErrorShape;
	},
): FormError<ErrorShape> | null;
export function formatResult<
	Schema extends GenericSchema | GenericSchemaAsync,
	ErrorShape = string[],
>(
	result: SafeParseResult<Schema>,
	options?: {
		includeValue?: boolean;
		formatIssues?: (issues: InferIssue<Schema>[], name: string) => ErrorShape;
	},
):
	| FormError<string[] | ErrorShape>
	| {
			error: FormError<string[] | ErrorShape> | null;
			value: InferOutput<Schema> | undefined;
	  }
	| null {
	let error: FormError<string[] | ErrorShape> | null = null;

	if (!result.success) {
		const errorByName: Record<string, InferIssue<Schema>[]> = {};
		for (const issue of result.issues) {
			if (!issue.path) {
				errorByName[''] ??= [];
				errorByName[''].push(issue);
				continue;
			}

			const name = issue.path.reduce<string>((name, segment) => {
				if (
					typeof segment.key !== 'string' &&
					typeof segment.key !== 'number'
				) {
					throw new Error(
						`Only string or numeric path segment schemes are supported. Received segment: ${segment.key}`,
					);
				}
				return appendPath(name, segment.key);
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
	}

	if (options?.includeValue) {
		return {
			error,
			value: result.success ? result.output : undefined,
		};
	}

	return error;
}
