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
	const count = useFormData(form.id, (data) => data.get(fields.tickets.name), {
		fallback: fields.tickets.defaultValue,
	});
	const pending = fetcher.state !== 'idle';

	return (
		<fetcher.Form
			{...form.props}
			method="post"
			action="?index#the-gist"
			className="ticket-form"
		>
			<label htmlFor={fields.email.id}>{text.email}</label>
			<input
				id={fields.email.id}
				type="email"
				name={fields.email.name}
				defaultValue={fields.email.defaultValue}
				aria-invalid={fields.email.ariaInvalid}
				aria-describedby={fields.email.ariaDescribedBy}
				autoComplete="off"
				required={fields.email.required}
			/>
			<div id={fields.email.errorId} role="alert">
				{fields.email.errors}
			</div>
			<label htmlFor={fields.tickets.id}>
				{text.tickets}{' '}
				<span>
					${ticketPrice} {text.each}
				</span>
			</label>
			<input
				id={fields.tickets.id}
				type="number"
				name={fields.tickets.name}
				defaultValue={fields.tickets.defaultValue}
				aria-invalid={fields.tickets.ariaInvalid}
				aria-describedby={fields.tickets.ariaDescribedBy}
				min={fields.tickets.min}
				max={fields.tickets.max}
				required={fields.tickets.required}
			/>
			<div id={fields.tickets.errorId} role="alert">
				{fields.tickets.errors}
			</div>
			<div className="ticket-stub">
				<label htmlFor={fields.tickets.descriptionId}>{text.total}</label>
				<output id={fields.tickets.descriptionId} htmlFor={fields.tickets.id}>
					{fields.tickets.valid && count
						? `$${Number(count) * ticketPrice}`
						: '—'}
				</output>
				<button type="submit" disabled={pending} className="get-started">
					<span aria-hidden={pending}>{text.reserve}</span>
					{pending && <span>{text.pending}</span>}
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
