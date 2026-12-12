import { coerceFormValue } from '@conform-to/zod/v4/future';
import { z } from 'zod';
import type { TicketCopy } from './messages';

export const ticketPrice = 20;

export function createSchema({ invalidEmail, invalidCount }: TicketCopy) {
	return coerceFormValue(
		z.object({
			email: z.email({ error: invalidEmail }),
			tickets: z
				.int({ error: invalidCount })
				.min(1, invalidCount)
				.max(5, invalidCount),
		}),
	);
}
