import * as yup from 'yup';
import { formatResult } from '../../format';

/**
 * Validates synchronously and returns the parsed value or the errors by field name.
 */
export function getResult(schema: yup.ISchema<any>, value: unknown) {
	try {
		return {
			success: true,
			data: (schema as yup.AnySchema).validateSync(value, {
				abortEarly: false,
			}),
		};
	} catch (error) {
		const { formErrors, fieldErrors } = formatResult(error);

		return {
			success: false,
			error: formErrors ? { '': formErrors, ...fieldErrors } : fieldErrors,
		};
	}
}
