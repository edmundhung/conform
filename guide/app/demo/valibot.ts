import { parseWithValibot } from '@conform-to/valibot';
import * as v from 'valibot';

const schema = v.object({
	tickets: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(5)),
});

export function onValidate({ formData }: { formData: FormData }) {
	return parseWithValibot(formData, { schema });
}
