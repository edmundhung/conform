import { configureCoercion as baseConfigureCoercion } from './coercion';

export { formatResult } from './format';
export { isSchema, getConstraints } from './schema';

function defaultDate(text: string): Date {
	const date = new Date(shouldAppendUtcSuffix(text) ? `${text}Z` : text);

	if (isNaN(date.getTime())) {
		throw new Error('Invalid date');
	}

	return date;
}

function shouldAppendUtcSuffix(datetimeString: string): boolean {
	if (datetimeString.includes(' ')) {
		return false;
	}

	const separatorIndex = datetimeString.indexOf('T');

	if (separatorIndex < 0) {
		return false;
	}

	const time = datetimeString.slice(separatorIndex + 1);

	return !(
		time.toUpperCase().endsWith('Z') ||
		time.includes('+') ||
		time.includes('-')
	);
}

export function configureCoercion(
	config?: Parameters<typeof baseConfigureCoercion>[0],
): ReturnType<typeof baseConfigureCoercion> {
	return baseConfigureCoercion({
		...config,
		type: {
			...config?.type,
			date: config?.type?.date ?? defaultDate,
		},
	});
}

const defaultCoercion = configureCoercion();

/**
 * Enhances a schema to coerce form values and strip empty values before validation.
 * Use `configureCoercion` to override empty-string handling and type-specific coercion.
 *
 * Results are cached per schema, so this can be called inline.
 *
 * **Example:**
 *
 * ```tsx
 * import { coerceFormValue } from '@conform-to/yup/future';
 * import * as yup from 'yup';
 *
 * const schema = coerceFormValue(yup.object({
 *   age: yup.number(),
 *   subscribe: yup.boolean().required(),
 * }));
 *
 * schema.validateSync({ age: '', subscribe: 'on' });
 * // { age: undefined, subscribe: true }
 * ```
 */
export const coerceFormValue = defaultCoercion.coerceFormValue;

/**
 * Enhances a schema to coerce form values without running validation.
 * This is useful for reading current form values as typed data.
 *
 * It skips tests, defaults, and transforms, and does not strip empty strings
 * to `undefined`. Type checks, `required()` and `oneOf()` still apply.
 *
 * For number, boolean, and date schemas, empty strings and other failed
 * string coercions still become fallback values:
 *
 * - `yup.number()` -> `NaN`
 * - `yup.boolean()` -> `false`
 * - `yup.date()` -> `Invalid Date`
 *
 * Use `configureCoercion` to override type-specific coercion.
 *
 * Results are cached per schema, so this can be called inline.
 *
 * **Example:**
 *
 * ```tsx
 * import { coerceStructure } from '@conform-to/yup/future';
 * import * as yup from 'yup';
 *
 * const schema = coerceStructure(yup.object({
 *   age: yup.number().min(10),
 * }));
 *
 * schema.validateSync({ age: '3' });
 * // { age: 3 }
 * ```
 */
export const coerceStructure = defaultCoercion.coerceStructure;
