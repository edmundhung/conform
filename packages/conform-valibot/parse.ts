import {
	type Intent,
	type ParseSubmissionOptions,
	type Submission,
	parse as baseParse,
	formatPaths,
} from '@conform-to/dom';
import {
	type BaseIssue,
	type Config,
	type GenericSchema,
	type GenericSchemaAsync,
	type InferOutput,
	type SafeParseResult,
	safeParse,
	safeParseAsync,
} from 'valibot';
import { coerceFormValue } from './coercion';

export const conformValibotMessage = {
	VALIDATION_SKIPPED: '__skipped__',
	VALIDATION_UNDEFINED: '__undefined__',
};

type ErrorType = Record<string, string[] | null> | null;

export function parseWithValibot<Schema extends GenericSchema>(
	payload: FormData | URLSearchParams,
	config: {
		schema: Schema | ((intent: Intent | null) => Schema);
		disableAutoCoercion?: boolean;
		info?: Pick<
			Config<BaseIssue<unknown>>,
			'abortEarly' | 'abortPipeEarly' | 'lang'
		>;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Submission<InferOutput<Schema>>;
export function parseWithValibot<Schema extends GenericSchemaAsync>(
	payload: FormData | URLSearchParams,
	config: {
		schema: Schema | ((intent: Intent | null) => Schema);
		disableAutoCoercion?: boolean;
		info?: Pick<
			Config<BaseIssue<unknown>>,
			'abortEarly' | 'abortPipeEarly' | 'lang'
		>;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Promise<Submission<InferOutput<Schema>>>;
export function parseWithValibot<
	Schema extends GenericSchema | GenericSchemaAsync,
>(
	payload: FormData | URLSearchParams,
	config: {
		schema: Schema | ((intent: Intent | null) => Schema);
		disableAutoCoercion?: boolean;
		info?: Pick<
			Config<BaseIssue<unknown>>,
			'abortEarly' | 'abortPipeEarly' | 'lang'
		>;
	} & Pick<ParseSubmissionOptions, 'allowMissingItems'>,
): Submission<InferOutput<Schema>> | Promise<Submission<InferOutput<Schema>>> {
	return baseParse<InferOutput<Schema>, string[]>(payload, {
		allowMissingItems: config.allowMissingItems,
		resolve(payload, intent) {
			const baseSchema =
				typeof config.schema === 'function'
					? config.schema(intent)
					: config.schema;
			const schema = config.disableAutoCoercion
				? baseSchema
				: coerceFormValue(baseSchema);

			const resolveResult = (
				result: SafeParseResult<Schema>,
			): { value: InferOutput<Schema> } | { error: ErrorType } => {
				if (result.success) {
					return {
						value: result.output,
					};
				}

				return {
					error: result.issues.reduce<ErrorType>((result, e) => {
						if (
							result === null ||
							e.message === conformValibotMessage.VALIDATION_UNDEFINED
						) {
							return null;
						}

						const name = formatPaths(
							e.path?.map((d) => d.key as string | number) ?? [],
						);

						// `__proto__` can't be a field name, and setting it would change the
						// prototype instead of adding an entry, so the issue would be lost
						if (name === '__proto__') {
							throw new Error('Issues at "__proto__" are not supported');
						}

						// Reads own keys only, so a name like `toString` doesn't pick up the built-in one
						const messages = Object.prototype.hasOwnProperty.call(result, name)
							? result[name]
							: undefined;

						result[name] =
							messages === null ||
							e.message === conformValibotMessage.VALIDATION_SKIPPED
								? null
								: [...(messages ?? []), e.message];

						return result;
					}, {}),
				};
			};

			if (schema.async === true) {
				return safeParseAsync(schema, payload, config.info).then(resolveResult);
			}

			return resolveResult(safeParse(schema, payload, config.info));
		},
	});
}
