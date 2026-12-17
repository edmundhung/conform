import { useFormData } from '@conform-to/react/future';
import { useRef } from 'react';
import { Fence, useRootLoaderData } from '~/components';
import { Icon } from '~/icon';
import { useForm } from './forms';
import configuration from './forms.ts?raw';

const copy = {
	en: {
		screen: 'Screen',
		reveal: 'Reveal checkboxes',
		admit: 'Admit two',
		seats: 'Seats',
		start: 'Pick two seats.',
		more: 'Pick one more.',
		less: 'Keep just two.',
		row: 'Pick the same row.',
		gap: 'Sit side by side.',
		aisle: 'Mind the aisle!',
		valid: 'You’re together!',
		setup: 'Where does pickerProps come from?',
	},
	ja: {
		screen: 'スクリーン',
		reveal: 'チェックボックスを表示',
		admit: '2名様',
		seats: '座席',
		start: '2席選んでください。',
		more: 'あと1席選んでください。',
		less: '2席まで選べます。',
		row: '同じ列を選んでください。',
		gap: '隣り合う席を選んでください。',
		aisle: '間に通路があります。',
		valid: '隣同士で座れます！',
		setup: 'pickerProps の定義を見る',
	},
};

const rows = ['A', 'B', 'C', 'D'];
const columns = [1, 2, 3, 4, 5, 6];
const taken = ['A2', 'A5', 'B6', 'C1', 'C2', 'C4', 'D5'];

function checkPair(seats: string[], text: typeof copy.en) {
	if (!seats.length) return text.start;
	if (seats.length === 1) return text.more;
	if (seats.length > 2) return text.less;
	const [first, second] = seats;
	if (first[0] !== second[0]) return text.row;
	if (Number(second[1]) !== Number(first[1]) + 1) return text.gap;
	if (Number(first[1]) === columns.length / 2) return text.aisle;
}

function useSeatCopy() {
	return useRootLoaderData().language.code === 'ja' ? copy.ja : copy.en;
}

export function SeatDemo() {
	const text = useSeatCopy();
	const { form, fields } = useForm<{ seats: string[] }, string[]>({
		defaultValue: { seats: ['B3'] },
		onValidate({ formData, error }) {
			const message = checkPair(formData.getAll('seats').map(String), text);
			if (message) error.fieldErrors.seats = [message];
			return error;
		},
	});

	return (
		<form {...form.props} className="cinema" method="dialog">
			<SeatPicker {...fields.seats.pickerProps} />
		</form>
	);
}

export function SeatSetup() {
	const text = useSeatCopy();
	return (
		<>
			<code>
				{'<SeatPicker '}
				<span>
					{'{...fields.seats.'}
					<mark>pickerProps</mark>
					{'} />'}
				</span>
			</code>
			<details>
				<summary className="toggle-code">
					<Icon name="plus" />
					<Icon name="minus" />
					{text.setup}
				</summary>
				<Fence language="tsx" toolbar="forms.ts">
					{configuration.replace('/future', '').replaceAll('\t', '  ')}
				</Fence>
			</details>
		</>
	);
}

function SeatPicker({
	name,
	defaultSeats,
	error,
}: {
	name: string;
	defaultSeats: string[];
	error?: string;
}) {
	const text = useSeatCopy();
	const ref = useRef<HTMLFieldSetElement>(null);
	const seats = useFormData(ref, (data) => data.getAll(name), {
		fallback: defaultSeats,
	});
	const valid = seats.length === 2 && !error;

	return (
		<fieldset ref={ref} aria-invalid={error ? true : undefined}>
			<legend className="sr-only">{text.seats}</legend>
			<div className="auditorium">
				<div className="screen" aria-hidden>
					{text.screen}
				</div>
				<div className="seat-map">
					<div className="seat-row" aria-hidden>
						<span />
						{columns.map((number) => (
							<span key={number}>{number}</span>
						))}
					</div>
					{rows.map((row) => (
						<div key={row} className="seat-row">
							<span aria-hidden>{row}</span>
							{columns.map((number) => {
								const seat = `${row}${number}`;
								return (
									<label key={seat} title={seat}>
										<input
											type="checkbox"
											name={name}
											value={seat}
											aria-label={seat}
											defaultChecked={defaultSeats.includes(seat)}
											disabled={taken.includes(seat)}
										/>
										<Chair />
									</label>
								);
							})}
						</div>
					))}
				</div>
				<label className="reveal-seats">
					<input type="checkbox" />
					{text.reveal}
				</label>
			</div>
			<div className="admission" data-valid={valid}>
				<span>{text.admit}</span>
				<output>
					<span className="seat-numbers">
						{text.seats}
						<strong>
							{seats.length > 2
								? `${seats.length} / 2`
								: `${seats[0] ?? '––'} ${seats[1] ?? '––'}`}
						</strong>
					</span>
					<span className="seat-data">
						<code>data.getAll('{name}')</code>
						<code>{JSON.stringify(seats)}</code>
					</span>
					<span>
						{valid && <Icon name="check" />}{' '}
						{error ?? (valid ? text.valid : text.more)}
					</span>
				</output>
				<div className="barcode" aria-hidden />
			</div>
		</fieldset>
	);
}

function Chair() {
	return (
		<svg
			width="32"
			height="32"
			viewBox="0 0 16 16"
			fill="currentColor"
			aria-hidden
		>
			<path d="M3 1h10v1h1v5h2v6h-2v2h-2v-2H4v2H2v-2H0V7h2V2h1z" />
			<path fill="var(--cushion)" d="M3 2h10v5h-1v2H4V7H3zM4 10h8v2H4z" />
			<path fill="var(--armrest)" d="M1 8h2v4H1zm12 0h2v4h-2z" />
			<path
				className="chair-check"
				d="M4 5h2v1h1v1h1V6h1V5h1V4h1V3h1v2h-1v1h-1v1H9v1H7V7H6V6H4z"
			/>
		</svg>
	);
}
