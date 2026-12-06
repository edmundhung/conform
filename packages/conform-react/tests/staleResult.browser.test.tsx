/// <reference types="@vitest/browser/matchers" />
import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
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
	}: {
		lastResult?: SubmissionResult<string[]>;
		onSubmit: (formData: FormData) => void;
		onError?: () => void;
		formKey?: string;
	}) {
		const { form, fields, intent } = useForm({
			key: formKey,
			defaultValue: { items: [{ name: 'ONE' }], password: 'secret' },
			lastResult,
			onValidate: () => null,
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
					defaultValue={fields.password.defaultValue}
				/>
				<input type="file" name="attachment" multiple aria-label="Attachment" />
				<output>{form.errors?.join(', ') ?? 'No errors'}</output>
				{Object.entries(actions).map(([name, action]) => (
					<button key={name} type="button" onClick={action}>
						{name}
					</button>
				))}
				<button>Submit</button>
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

	test('ignores an earlier result after the form key changes', async () => {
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
			<Form onSubmit={onSubmit} onError={onError} formKey="second" />,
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
	});

	test('compares local values when the server hides a field', async () => {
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
