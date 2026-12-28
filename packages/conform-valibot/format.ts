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
		/** Custom function to format validation issues for each field */
		formatIssues: (issues: InferIssue<Schema>[], name: string) => ErrorShape;
	},
): {
	error: FormError<ErrorShape> | null;
	value: InferOutput<Schema> | undefined;
};
export function formatResult<
	Schema extends GenericSchema | GenericSchemaAsync,
	ErrorShape = string[],
>(
	result: SafeParseResult<Schema>,
	options?: {
		formatIssues?: (issues: InferIssue<Schema>[], name: string) => ErrorShape;
	},
): {
	error: FormError<string[] | ErrorShape> | null;
	value: InferOutput<Schema> | undefined;
} {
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

	return {
		error,
		value: result.success ? result.output : undefined,
	};
}
