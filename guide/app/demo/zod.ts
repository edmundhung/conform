import { parseWithZod } from '@conform-to/zod/v4';
import { z } from 'zod';

const schema = z.object({
	tickets: z.int().min(1).max(5),
});

export function onValidate({ formData }: { formData: FormData }) {
	return parseWithZod(formData, { schema });
}
