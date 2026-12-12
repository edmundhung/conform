import { parseWithYup } from '@conform-to/yup';
import * as yup from 'yup';

const schema = yup.object({
	tickets: yup.number().integer().min(1).max(5).required(),
});

export function onValidate({ formData }: { formData: FormData }) {
	return parseWithYup(formData, { schema });
}
