import {
	type BaseIssue,
	type Config,
	type GenericSchema,
	type GenericSchemaAsync,
	type SafeParseResult,
	safeParse,
	safeParseAsync,
} from 'valibot';
import { formatPath, parseSubmission } from '@conform-to/dom/future';
import { coerceFormValue } from '../../coercion';

export function getResult<Output>(
	result: SafeParseResult<GenericSchema | GenericSchemaAsync>,
):
	| { success: false; error: Record<string, string[]> }
	| { success: true; data: Output } {
	if (result.success) {
		return { success: true, data: result.output as Output };
	}

	const error: Record<string, string[]> = {};

	for (const issue of result.issues) {
		const name = formatPath(
			issue.path?.map((d) => d.key as string | number) ?? [],
		);

		error[name] ??= [];
		error[name].push(issue.message);
	}

	return { success: false, error };
}

/**
 * Parses the form data with the schema after applying `coerceFormValue`.
 */
export function parseFormData(
	formData: FormData | URLSearchParams,
	options: { schema: GenericSchema; config?: Config<BaseIssue<unknown>> },
): ReturnType<typeof getResult>;
export function parseFormData(
	formData: FormData | URLSearchParams,
	options: {
		schema: GenericSchemaAsync;
		config?: Config<BaseIssue<unknown>>;
	},
): Promise<ReturnType<typeof getResult>>;
export function parseFormData(
	formData: FormData | URLSearchParams,
	options: {
		schema: GenericSchema | GenericSchemaAsync;
		config?: Config<BaseIssue<unknown>>;
	},
): ReturnType<typeof getResult> | Promise<ReturnType<typeof getResult>> {
	const { payload } = parseSubmission(formData);
	const schema = coerceFormValue(options.schema);

	if (schema.async) {
		return safeParseAsync(schema, payload, options.config).then(getResult);
	}

	return getResult(safeParse(schema, payload, options.config));
}
