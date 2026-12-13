import {
	defineCustomState,
	useForm,
	useFormData,
} from '@conform-to/react/future';
import { useMemo } from 'react';
import { useActionData, useFetcher } from 'react-router';
import type { action } from '~/routes/_index';
import { createSchema, ticketPrice } from './schema';
import type { TicketCopy } from './messages';

export function TicketForm({ text }: { text: TicketCopy }) {
	const fetcher = useFetcher<typeof action>();
	const actionData = useActionData<typeof action>();
	const { schema, constraint } = useMemo(() => createSchema(text), [text]);
	const { form, fields } = useForm(schema, {
		lastResult: fetcher.data ?? actionData,
		constraint,
		defaultValue: { email: 'hello@example.com', tickets: 2 },
		shouldValidate: 'onBlur',
		shouldRevalidate: 'onInput',
		customState: { confirmed },
	});
	const { email, tickets } = fields;
	const count = useFormData(form.id, (data) => data.get(tickets.name), {
		fallback: tickets.defaultValue,
	});
	const total =
		tickets.valid && count ? `$${Number(count) * ticketPrice}` : '—';
	const pending = fetcher.state !== 'idle';

	return (
		<fetcher.Form
			{...form.props}
			method="post"
			action="?index#the-gist"
			className="ticket-form"
		>
			<label htmlFor={email.id}>{text.email}</label>
			<input
				id={email.id}
				type="email"
				name={email.name}
				defaultValue={email.defaultValue}
				aria-invalid={email.ariaInvalid}
				aria-describedby={email.ariaDescribedBy}
				autoComplete="off"
				required={email.required}
			/>
			<div id={email.errorId} role="alert">
				{email.errors}
			</div>
			<label htmlFor={tickets.id}>
				{text.tickets}{' '}
				<span>
					${ticketPrice} {text.each}
				</span>
			</label>
			<input
				id={tickets.id}
				type="number"
				name={tickets.name}
				defaultValue={tickets.defaultValue}
				aria-invalid={tickets.ariaInvalid}
				aria-describedby={tickets.ariaDescribedBy}
				min={tickets.min}
				max={tickets.max}
				required={tickets.required}
			/>
			<div id={tickets.errorId} role="alert">
				{tickets.errors}
			</div>
			<div className="ticket-stub">
				<label htmlFor={tickets.descriptionId}>{text.total}</label>
				<output id={tickets.descriptionId} htmlFor={tickets.id}>
					{total}
				</output>
				<button type="submit" disabled={pending} className="get-started">
					{pending ? text.pending : text.reserve}
				</button>
			</div>
			<div role="status">
				{form.customState.confirmed ? text.success : text.note}
			</div>
		</fetcher.Form>
	);
}

const confirmed = defineCustomState({
	initialize: () => false,
	handleResult(_, { phase, result }) {
		return phase === 'server' && result.error === null;
	},
});
