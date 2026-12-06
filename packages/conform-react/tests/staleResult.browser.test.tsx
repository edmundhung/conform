/// <reference types="@vitest/browser/matchers" />
import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { startTransition, Suspense, useState } from 'react';
import {
	configureForms,
	parseSubmission,
	report,
	type FormValue,
	type SubmissionResult,
	useForm as useFormDefault,
} from '../future';

const configured = configureForms();

function createResult(
	formData: FormData,
	message = 'Server error',
	options: {
		reset?: boolean;
		targetValue?: Record<string, FormValue>;
		hideFields?: string[];
	} = {},
) {
	return report<string[]>(parseSubmission(formData), {
		error: { formErrors: [message] },
		...options,
	});
}

describe.each([
	{ name: 'default', useForm: useFormDefault },
	{ name: 'configureForms', useForm: configured.useForm },
])('future export: stale submission results - $name', ({ useForm }) => {
	function Form({
		lastResult,
		onSubmit,
		onError,
		formKey,
		onValidate,
		suspend,
		withAttachment = true,
		submitterName,
	}: {
		lastResult?: SubmissionResult<string[]>;
		onSubmit: (formData: FormData) => void;
		onError?: () => void;
		formKey?: string;
		onValidate?: () => null | Promise<{ error: null }>;
		suspend?: () => void;
		withAttachment?: boolean;
		submitterName?: string;
	}) {
		const { form, fields, intent } = useForm({
			key: formKey,
			defaultValue: { items: [{ name: 'ONE' }], password: 'secret' },
			lastResult,
			onValidate: onValidate ?? (() => null),
			onError,
			onSubmit(event, { formData }) {
				event.preventDefault();
				onSubmit(formData);
			},
		});
		const actions = {
			Insert: () =>
				intent.insert({
					name: fields.items.name,
					defaultValue: { name: 'TWO' },
				}),
			Remove: () => intent.remove({ name: fields.items.name, index: 0 }),
			Reorder: () =>
				intent.reorder({ name: fields.items.name, from: 0, to: 1 }),
			Update: () => intent.update({ name: 'items[0].name', value: 'UPDATED' }),
			'Update unchanged': () =>
				intent.update({ name: 'items[0].name', value: 'ONE' }),
			Validate: () => intent.validate(),
			Reset: () => intent.reset(),
		};
		suspend?.();

		return (
			<form key={form.key} {...form.props}>
				{fields.items.getFieldList().map((item, index) => {
					const fields = item.getFieldset();
					return (
						<input
							key={item.key}
							name={fields.name.name}
							defaultValue={fields.name.defaultValue}
							aria-label={`Item #${index + 1}`}
						/>
					);
				})}
				<input
					type="password"
					name="password"
					aria-label="Password"
					defaultValue={fields.password.defaultValue}
				/>
				{withAttachment && (
					<input
						type="file"
						name="attachment"
						multiple
						aria-label="Attachment"
					/>
				)}
				<output>{form.errors?.join(', ') ?? 'No errors'}</output>
				{Object.entries(actions).map(([name, action]) => (
					<button key={name} type="button" onClick={action}>
						{name}
					</button>
				))}
				<button name={submitterName} value="save">
					Submit
				</button>
			</form>
		);
	}

	test.each([
		{ action: 'Reset', count: 1, first: 'ONE' },
		{ action: 'Insert', count: 3, first: 'ONE' },
		{ action: 'Remove', count: 1, first: 'TWO' },
		{ action: 'Reorder', count: 2, first: 'TWO' },
		{ action: 'Update', count: 2, first: 'UPDATED' },
	])(
		'ignores an earlier result after $action changes the form',
		async ({ action, count, first }) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			const onError = vi.fn();
			const screen = render(<Form onSubmit={onSubmit} onError={onError} />);
			await userEvent.click(
				screen.getByRole('button', { name: 'Insert', exact: true }),
			);
			await userEvent.click(
				screen.getByRole('button', { name: 'Submit', exact: true }),
			);
			const result = createResult(onSubmit.mock.calls[0]![0]);

			await userEvent.click(
				screen.getByRole('button', { name: action, exact: true }),
			);
			screen.rerender(
				<Form onSubmit={onSubmit} onError={onError} lastResult={result} />,
			);

			await expect.element(screen.getByLabelText('Item #1')).toHaveValue(first);
			await expect
				.element(screen.getByLabelText(`Item #${count}`))
				.toBeInTheDocument();
			await expect
				.element(screen.getByLabelText(`Item #${count + 1}`))
				.not.toBeInTheDocument();
			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent('No errors');
			expect(onError).not.toHaveBeenCalled();
			expect(onSubmit).toHaveBeenCalledTimes(1);
		},
	);

	test.each(['Validate', 'Update unchanged'])(
		'accepts a result after %s leaves values unchanged',
		async (action) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			const screen = render(<Form onSubmit={onSubmit} />);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			await userEvent.click(
				screen.getByRole('button', { name: action, exact: true }),
			);

			screen.rerender(
				<Form
					onSubmit={onSubmit}
					lastResult={createResult(onSubmit.mock.calls[0]![0])}
				/>,
			);

			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent('Server error');
			await userEvent.click(screen.getByRole('button', { name: 'Validate' }));
			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent('Server error');
		},
	);

	test('keeps a reset with identical values until another submission', async () => {
		const onSubmit = vi.fn<(formData: FormData) => void>();
		const onError = vi.fn();
		const screen = render(<Form onSubmit={onSubmit} onError={onError} />);
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		const earlierResult = createResult(onSubmit.mock.calls[0]![0]);
		await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
		await userEvent.click(screen.getByRole('button', { name: 'Validate' }));

		screen.rerender(
			<Form onSubmit={onSubmit} onError={onError} lastResult={earlierResult} />,
		);
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('No errors');
		expect(onError).not.toHaveBeenCalled();

		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		const currentResult = createResult(
			onSubmit.mock.calls[1]![0],
			'Current result',
		);
		screen.rerender(
			<Form onSubmit={onSubmit} onError={onError} lastResult={currentResult} />,
		);
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Current result');
	});

	test.each(['same render', 'later render'])(
		'ignores an earlier result delivered with a key change: %s',
		async (timing) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			const onError = vi.fn();
			const screen = render(
				<Form onSubmit={onSubmit} onError={onError} formKey="first" />,
			);
			await userEvent.click(
				screen.getByRole('button', { name: 'Insert', exact: true }),
			);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			const result = createResult(onSubmit.mock.calls[0]![0]);

			screen.rerender(
				<Form
					onSubmit={onSubmit}
					onError={onError}
					formKey="second"
					lastResult={timing === 'same render' ? result : undefined}
				/>,
			);
			await expect
				.element(screen.getByLabelText('Item #2'))
				.not.toBeInTheDocument();
			screen.rerender(
				<Form
					onSubmit={onSubmit}
					onError={onError}
					formKey="second"
					lastResult={result}
				/>,
			);

			await expect
				.element(screen.getByLabelText('Item #2'))
				.not.toBeInTheDocument();
			expect(onError).not.toHaveBeenCalled();
		},
	);

	test('accepts and preserves errors after an unchanged multi-select update', async () => {
		const onSubmit = vi.fn<(formData: FormData) => void>();
		function SelectForm({
			lastResult,
		}: {
			lastResult?: SubmissionResult<string[]>;
		}) {
			const { form, intent } = useForm({
				defaultValue: { colors: ['red'] },
				lastResult,
				onValidate: () => null,
				onSubmit(event, { formData }) {
					event.preventDefault();
					onSubmit(formData);
				},
			});
			return (
				<form {...form.props}>
					<select
						name="colors"
						multiple
						defaultValue={['red']}
						aria-label="Colors"
					>
						<option value="red">Red</option>
						<option value="blue">Blue</option>
					</select>
					<output>{form.errors?.join(', ') ?? 'No errors'}</output>
					<button
						type="button"
						onClick={() => intent.update({ name: 'colors', value: ['red'] })}
					>
						Update
					</button>
					<button>Submit</button>
				</form>
			);
		}
		const screen = render(<SelectForm />);
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		expect(parseSubmission(onSubmit.mock.calls[0]![0]).payload).toEqual({
			colors: 'red',
		});
		await userEvent.click(screen.getByRole('button', { name: 'Update' }));
		screen.rerender(
			<SelectForm lastResult={createResult(onSubmit.mock.calls[0]![0])} />,
		);
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Server error');
		await userEvent.click(screen.getByRole('button', { name: 'Update' }));
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Server error');
	});

	test.each(['validation', 'server result'])(
		'preserves a pending %s when a key-change render is abandoned',
		async (pending) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			const onSuspendedRender = vi.fn();
			const never = new Promise<never>(() => {});
			let resolveValidation!: (result: { error: null }) => void;
			const validation = new Promise<{ error: null }>((resolve) => {
				resolveValidation = resolve;
			});
			const onValidate = vi.fn(() => validation);
			function ConcurrentForm() {
				const [formKey, setFormKey] = useState('first');
				const [lastResult, setLastResult] =
					useState<SubmissionResult<string[]>>();
				return (
					<>
						<button onClick={() => startTransition(() => setFormKey('second'))}>
							Try key change
						</button>
						<button onClick={() => setFormKey('first')}>Keep form</button>
						<button
							onClick={() =>
								setLastResult(createResult(onSubmit.mock.calls[0]![0]))
							}
						>
							Deliver result
						</button>
						<Suspense fallback={<p>Loading form</p>}>
							<Form
								formKey={formKey}
								withAttachment={false}
								onSubmit={onSubmit}
								lastResult={lastResult}
								onValidate={pending === 'validation' ? onValidate : undefined}
								suspend={
									formKey === 'second'
										? () => {
												onSuspendedRender();
												throw never;
											}
										: undefined
								}
							/>
						</Suspense>
					</>
				);
			}
			const screen = render(<ConcurrentForm />);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			await userEvent.click(
				screen.getByRole('button', { name: 'Try key change' }),
			);
			await expect
				.poll(() => onSuspendedRender.mock.calls.length)
				.toBeGreaterThan(0);
			await expect.element(screen.getByLabelText('Item #1')).toHaveValue('ONE');
			await expect
				.element(screen.getByText('Loading form'))
				.not.toBeInTheDocument();
			await userEvent.click(screen.getByRole('button', { name: 'Keep form' }));
			if (pending === 'validation') {
				expect(onSubmit).not.toHaveBeenCalled();
				resolveValidation({ error: null });
				await expect.poll(() => onSubmit.mock.calls.length).toBe(1);
			} else {
				await userEvent.click(
					screen.getByRole('button', { name: 'Deliver result' }),
				);
				await expect
					.element(screen.getByRole('status'))
					.toHaveTextContent('Server error');
			}
		},
	);

	test('accepts a result when the server hides a field', async () => {
		const onSubmit = vi.fn<(formData: FormData) => void>();
		const screen = render(<Form onSubmit={onSubmit} />);
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		const result = createResult(onSubmit.mock.calls[0]![0], 'Server error', {
			hideFields: ['password'],
		});
		await userEvent.click(screen.getByRole('button', { name: 'Validate' }));

		screen.rerender(<Form onSubmit={onSubmit} lastResult={result} />);
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Server error');
	});

	test.each([
		{ field: 'Item #1', value: 'CHANGED', applies: false },
		{ field: 'Password', value: 'changed secret', applies: true },
	])(
		'checks current values without validation: $field',
		async ({ field, value, applies }) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			const onError = vi.fn();
			const screen = render(<Form onSubmit={onSubmit} onError={onError} />);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			const result = createResult(onSubmit.mock.calls[0]![0], 'Server error', {
				hideFields: ['password'],
			});
			await userEvent.fill(screen.getByLabelText(field), value);
			screen.rerender(
				<Form onSubmit={onSubmit} onError={onError} lastResult={result} />,
			);
			await expect.element(screen.getByLabelText(field)).toHaveValue(value);
			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent(applies ? 'Server error' : 'No errors');
			expect(onError).toHaveBeenCalledTimes(applies ? 1 : 0);
		},
	);

	test('includes the original named submit button in the current payload', async () => {
		const onSubmit = vi.fn<(formData: FormData) => void>();
		const screen = render(<Form onSubmit={onSubmit} submitterName="action" />);
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		expect(onSubmit.mock.calls[0]![0].get('action')).toBe('save');
		screen.rerender(
			<Form
				onSubmit={onSubmit}
				submitterName="action"
				lastResult={createResult(onSubmit.mock.calls[0]![0])}
			/>,
		);
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Server error');
	});

	test.each([false, true])(
		'compares a sparse serialized submission after enabling its first field: %s',
		async (enable) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			function SparseForm({
				lastResult,
			}: {
				lastResult?: SubmissionResult<string[]>;
			}) {
				const [enabled, setEnabled] = useState(false);
				const { form } = useForm({
					lastResult,
					onValidate: () => null,
					onSubmit(event, { formData }) {
						event.preventDefault();
						onSubmit(formData);
					},
				});
				return (
					<form {...form.props}>
						<input name="items[0]" defaultValue="A" disabled={!enabled} />
						<input name="items[1]" defaultValue="B" />
						<output>{form.errors?.join(', ') ?? 'No errors'}</output>
						<button type="button" onClick={() => setEnabled(true)}>
							Enable first field
						</button>
						<button>Submit</button>
					</form>
				);
			}
			const screen = render(<SparseForm />);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			const result: SubmissionResult<string[]> = JSON.parse(
				JSON.stringify(createResult(onSubmit.mock.calls[0]![0])),
			);
			expect(result.submission.payload).toEqual({ items: [null, 'B'] });
			if (enable) {
				await userEvent.click(
					screen.getByRole('button', { name: 'Enable first field' }),
				);
			}
			screen.rerender(<SparseForm lastResult={result} />);
			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent(enable ? 'No errors' : 'Server error');
		},
	);

	test.each(['ONE', 'UPDATED'])(
		'compares values after a batched update to %s',
		async (value) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			function BatchedForm() {
				const [lastResult, setLastResult] =
					useState<SubmissionResult<string[]>>();
				const { form, intent } = useForm({
					lastResult,
					defaultValue: { title: 'ONE' },
					onValidate: () => null,
					onSubmit(event, { formData }) {
						event.preventDefault();
						onSubmit(formData);
					},
				});
				return (
					<form {...form.props}>
						<input name="title" defaultValue="ONE" aria-label="Title" />
						<output>{form.errors?.join(', ') ?? 'No errors'}</output>
						<button
							type="button"
							onClick={() => {
								intent.update({ name: 'title', value });
								setLastResult(createResult(onSubmit.mock.calls[0]![0]));
							}}
						>
							Update and deliver
						</button>
						<button name="action" value="save">
							Submit
						</button>
					</form>
				);
			}
			const screen = render(<BatchedForm />);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			await userEvent.click(
				screen.getByRole('button', { name: 'Update and deliver' }),
			);
			await expect.element(screen.getByLabelText('Title')).toHaveValue(value);
			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent(value === 'ONE' ? 'Server error' : 'No errors');
		},
	);

	test('ignores file changes when accepting and preserving server errors', async () => {
		const onSubmit = vi.fn<(formData: FormData) => void>();
		const screen = render(<Form onSubmit={onSubmit} />);
		const attachment = screen.getByLabelText('Attachment');
		await userEvent.upload(attachment, new File(['first'], 'first.txt'));
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		const result = createResult(onSubmit.mock.calls[0]![0]);
		await userEvent.upload(attachment, [
			new File(['second'], 'second.txt'),
			new File(['third'], 'third.txt'),
		]);
		await userEvent.click(screen.getByRole('button', { name: 'Validate' }));

		screen.rerender(<Form onSubmit={onSubmit} lastResult={result} />);
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Server error');
		await userEvent.click(screen.getByRole('button', { name: 'Validate' }));
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Server error');
		await userEvent.fill(screen.getByLabelText('Item #1'), 'CHANGED');
		await userEvent.click(screen.getByRole('button', { name: 'Validate' }));
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('No errors');
	});

	test.each([
		{ name: 'reset', options: { reset: true } },
		{
			name: 'target value',
			options: { targetValue: { items: [{ name: 'SERVER' }] } },
		},
	])(
		'ignores a delayed server $name after a newer value change',
		async ({ options }) => {
			const onSubmit = vi.fn<(formData: FormData) => void>();
			const screen = render(<Form onSubmit={onSubmit} />);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			const result = createResult(
				onSubmit.mock.calls[0]![0],
				'Server error',
				options,
			);
			await userEvent.click(
				screen.getByRole('button', { name: 'Insert', exact: true }),
			);

			screen.rerender(<Form onSubmit={onSubmit} lastResult={result} />);
			await expect.element(screen.getByLabelText('Item #2')).toHaveValue('TWO');
			await expect.element(screen.getByLabelText('Item #1')).toHaveValue('ONE');
		},
	);

	test('applies a server target value when the submitted values are still current', async () => {
		const onSubmit = vi.fn<(formData: FormData) => void>();
		const screen = render(<Form onSubmit={onSubmit} />);
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		const result = createResult(onSubmit.mock.calls[0]![0], 'Server error', {
			targetValue: { items: [{ name: 'SERVER' }] },
		});

		screen.rerender(<Form onSubmit={onSubmit} lastResult={result} />);
		await expect
			.element(screen.getByLabelText('Item #1'))
			.toHaveValue('SERVER');
	});

	test('applies the initial result without adding submitted fields', async () => {
		const formData = new FormData();
		formData.set('items[0].name', 'INITIAL');
		const onSubmit = vi.fn<(formData: FormData) => void>();
		const screen = render(
			<Form onSubmit={onSubmit} lastResult={createResult(formData)} />,
		);
		await expect
			.element(screen.getByLabelText('Item #1'))
			.toHaveValue('INITIAL');
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		expect([...onSubmit.mock.calls[0]![0].keys()]).toEqual([
			'items[0].name',
			'password',
			'attachment',
		]);
	});
});
