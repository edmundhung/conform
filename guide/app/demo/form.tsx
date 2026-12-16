import {
	defineCustomState,
	useForm,
	useFormData,
} from '@conform-to/react/future';
import { useMemo } from 'react';
import { useActionData, useFetcher } from 'react-router';
import type { action } from '~/routes/_index';
import { createSchema, ticketDefaults, ticketPrice } from './schema';
import { TicketCode } from './code';
import { messages } from './messages';

export function TicketDemo({ locale }: { locale: keyof typeof messages }) {
	const text = messages[locale];
	const fetcher = useFetcher<typeof action>();
	const actionData = useActionData<typeof action>();
	const { schema, constraint } = useMemo(() => createSchema(text), [text]);
	const { form, fields } = useForm(schema, {
		lastResult: fetcher.data ?? actionData,
		constraint,
		defaultValue: ticketDefaults,
		shouldValidate: 'onBlur',
		shouldRevalidate: 'onInput',
		customState: { response },
	});
	const count = useFormData(form.id, (data) => data.get(fields.tickets.name), {
		fallback: fields.tickets.defaultValue,
	});
	const pending = fetcher.state !== 'idle';
	const status = form.customState.response;
	const highlight = !fields.email.valid
		? 'email'
		: status === 'initial' && !fields.tickets.valid
			? 'tickets'
			: status;

	return (
		<div className="ticket-demo">
			<TicketCode locale={locale} highlight={highlight} />
			<div className="ticket-booking" id="reserve-tickets">
				<h3>{text.reserve}</h3>
				<p>{text.tryTickets}</p>
				<fetcher.Form
					{...form.props}
					method="post"
					action="?index#reserve-tickets"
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
						<output
							id={fields.tickets.descriptionId}
							htmlFor={fields.tickets.id}
						>
							{fields.tickets.valid && count
								? `$${Number(count) * ticketPrice}`
								: '—'}
						</output>
						<button type="submit" disabled={pending} className="get-started">
							<span aria-hidden={pending}>{text.reserve}</span>
							{pending && <span>{text.pending}</span>}
						</button>
					</div>
					<div role="status" data-confirmed={status === 'success'}>
						{status === 'success' ? text.success : text.note}
					</div>
				</fetcher.Form>
			</div>
		</div>
	);
}

const response = defineCustomState({
	initialize: (): 'initial' | 'server' | 'success' => 'initial',
	handleResult(_, { phase, result }) {
		if (phase !== 'server') return 'initial';
		return result.error === null ? 'success' : 'server';
	},
});
