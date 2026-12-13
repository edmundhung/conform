import { parseSubmission, report } from '@conform-to/react/future';
import { createSchema } from './schema';
import type { TicketCopy } from './messages';

export function checkTickets(formData: FormData, text: TicketCopy) {
	const submission = parseSubmission(formData);
	const { schema } = createSchema(text);
	const result = schema.safeParse(submission.payload);

	if (!result.success) {
		return report(submission, { error: result.error });
	}

	if (result.data.tickets > 3) {
		return report(submission, {
			error: { fieldErrors: { tickets: [text.availability] } },
		});
	}

	return report(submission, { error: null });
}
