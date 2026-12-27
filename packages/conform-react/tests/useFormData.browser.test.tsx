/// <reference types="@vitest/browser/matchers" />
import { describe, it, expect, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import {
	useControl,
	useForm as useFutureForm,
	useFormData,
} from '@conform-to/react/future';
import { useForm } from '@conform-to/react';
import { useRef, useState } from 'react';
import { parse } from '@conform-to/dom';

describe('future export: useFormData', () => {
	function useRenderCount(): number {
		const ref = useRef(0);
		return ++ref.current;
	}

	function Form(props: {
		id?: string;
		onSubmit?: React.FormEventHandler<HTMLFormElement>;
		acceptFiles?: boolean;
		fallback?: any;
		select: (formData: FormData | URLSearchParams, lastResult: any) => any;
		children: React.ReactNode;
	}) {
		const formRef = useRef<HTMLFormElement>(null);
		const result = useFormData(formRef, props.select, {
			acceptFiles: props.acceptFiles,
			fallback: props.fallback,
		});
		const count = useRenderCount();
		const [showChildren, setShowChildren] = useState(true);

		return (
			<form
				id={props.id}
				ref={formRef}
				encType={props.acceptFiles ? 'multipart/form-data' : undefined}
				onSubmit={props.onSubmit ?? ((event) => event.preventDefault())}
			>
				<pre data-testid="count">{count}</pre>
				<pre data-testid="result">
					{result === undefined
						? '<undefined>'
						: typeof result === 'string'
							? result
							: result instanceof File
								? result.name === '' && result.size === 0
									? '<empty file>'
									: result.name
								: JSON.stringify(result)}
				</pre>
				{showChildren ? <div>{props.children}</div> : null}
				<button type="button" onClick={() => setShowChildren(!showChildren)}>
					Toggle children
				</button>
			</form>
		);
	}

	function ConformForm(props: {
		defaultValue?: Record<string, any>;
		updateValue?: Record<string, any>;
		select: (formData: FormData | URLSearchParams, lastResult: any) => any;
		children: React.ReactNode;
	}) {
		const [form] = useForm({
			defaultValue: props.defaultValue,
			onValidate({ formData }) {
				return parse(formData, {
					resolve(payload) {
						return { value: payload };
					},
				});
			},
			onSubmit(event) {
				event.preventDefault();
			},
		});

		return (
			<>
				<Form id={form.id} select={props.select} onSubmit={form.onSubmit}>
					{props.children}
				</Form>
				<button
					type="button"
					onClick={() => form.update({ value: props.updateValue })}
				>
					Update
				</button>
				<button type="button" onClick={() => form.reset()}>
					Reset
				</button>
			</>
		);
	}

	it('reads the form once per update across subscribers with and without files', async () => {
		const first = vi.fn((data: URLSearchParams) => data.get('title'));
		const second = vi.fn((data: URLSearchParams) => data.get('action'));

		function Result() {
			const title = useFormData('example', first);
			const action = useFormData('example', second);
			const hasFile = useFormData(
				'example',
				(data) => data.get('file') instanceof File,
				{ acceptFiles: true },
			);

			return (
				<output>
					{title}:{action}:{hasFile ? 'file' : ''}
				</output>
			);
		}

		const screen = await render(
			<form
				id="example"
				data-testid="form"
				onSubmit={(event) => event.preventDefault()}
			>
				<textarea name="title" aria-label="Title" />
				<input type="file" name="file" />
				<button name="action" value="save">
					Save
				</button>
				<Result />
			</form>,
		);
		const output = screen.getByRole('status');
		const input = screen.getByLabelText('Title');
		const read = vi.fn();
		screen.getByTestId('form').element().addEventListener('formdata', read);

		await userEvent.type(input, 'ab');
		await expect.element(output).toHaveTextContent('ab::file');
		expect(read).toHaveBeenCalledTimes(2);
		expect(first.mock.lastCall?.[0]).toBe(second.mock.lastCall?.[0]);

		await userEvent.click(screen.getByText('Save'));
		await expect.element(output).toHaveTextContent('ab:save:file');
		expect(read).toHaveBeenCalledTimes(3);
	});

	it('reads the completed update instead of each intermediate field value', async () => {
		function Example() {
			const { form, intent } = useFutureForm({
				onValidate: () => ({ error: null }),
			});
			const result = useFormData(
				form.id,
				(data) => `${data.get('first')}:${data.get('last')}`,
			);

			return (
				<form {...form.props} data-testid="form">
					<textarea name="first" />
					<textarea name="last" />
					<output>{result}</output>
					<button
						type="button"
						onClick={() =>
							intent.update({ value: { first: 'Ada', last: 'Lovelace' } })
						}
					>
						Update
					</button>
				</form>
			);
		}

		const screen = await render(<Example />);
		const form = screen.getByTestId('form').element() as HTMLFormElement;
		const reads: string[] = [];
		form.addEventListener('formdata', ({ formData }) => {
			reads.push(`${formData.get('first')}:${formData.get('last')}`);
		});

		await userEvent.click(screen.getByText('Update'));
		await expect
			.element(screen.getByRole('status'))
			.toHaveTextContent('Ada:Lovelace');
		expect(reads.filter((value) => value.startsWith('Ada:'))).toEqual([
			'Ada:Lovelace',
		]);
	});

	it('keeps a completed update usable when a subscriber cannot read it', async (ctx) => {
		const failure = new Error('Form data read failed');
		const reported = vi.fn();
		const onError = (event: ErrorEvent) => {
			if (event.error === failure) {
				event.preventDefault();
				reported();
			}
		};
		window.addEventListener('error', onError);
		ctx.onTestFinished(() => window.removeEventListener('error', onError));

		const validate = vi.fn();
		function Example() {
			const { form, intent } = useFutureForm<{ name: string }>({
				onValidate({ payload }) {
					validate(payload.name);
					return { error: null };
				},
				onSubmit: (event) => event.preventDefault(),
			});
			const name = useFormData(form.id, (data) => data.get('name'));

			return (
				<form {...form.props} data-testid="form">
					<input name="name" aria-label="Name" />
					<output>{name}</output>
					<button
						type="button"
						onClick={() => intent.update({ value: { name: 'Alice' } })}
					>
						Update
					</button>
					<button>Submit</button>
				</form>
			);
		}

		const screen = await render(<Example />);
		const form = screen.getByTestId('form').element() as HTMLFormElement;
		function failRead({ formData }: FormDataEvent) {
			if (formData.get('name') === 'Alice') {
				form.removeEventListener('formdata', failRead);
				const file = new File([], 'example.txt');
				file.toString = () => {
					throw failure;
				};
				formData.append('file', file);
			}
		}
		form.addEventListener('formdata', failRead);

		await userEvent.click(screen.getByText('Update'));
		expect(reported).toHaveBeenCalledTimes(1);
		const input = screen.getByLabelText('Name');
		await expect.element(input).toHaveValue('Alice');
		await userEvent.fill(input, 'Bob');
		await expect.element(screen.getByRole('status')).toHaveTextContent('Bob');
		await userEvent.click(screen.getByText('Submit'));
		expect(validate).toHaveBeenLastCalledWith('Bob');
	});

	it('does not reuse data or the previous selection when switching forms', async () => {
		const select = vi.fn(
			(data: URLSearchParams, previous?: string) =>
				data.get('name') ?? previous ?? '',
		);
		function Example({ id }: { id: string }) {
			const name = useFormData(id, select, { fallback: 'missing' });
			return (
				<>
					<form id="first">
						<input name="name" defaultValue="Alice" />
					</form>
					<form id="second">
						<input name="name" defaultValue="Bob" />
					</form>
					<output>{name}</output>
				</>
			);
		}

		const screen = await render(<Example id="first" />);
		const output = screen.getByRole('status');
		await expect.element(output).toHaveTextContent('Alice');
		select.mockClear();
		await screen.rerender(<Example id="missing" />);
		await expect.element(output).toHaveTextContent('missing');
		expect(select).not.toHaveBeenCalled();
		await screen.rerender(<Example id="second" />);
		await expect.element(output).toHaveTextContent('Bob');
		expect(select.mock.calls[0]?.[1]).toBeUndefined();
	});

	it('does not reuse data or the previous selection when a ref switches forms', async () => {
		const select = vi.fn(
			(data: URLSearchParams, previous?: string) =>
				data.get('name') ?? previous ?? '',
		);
		function Example({ second }: { second: boolean }) {
			const formRef = useRef<HTMLFormElement>(null);
			const name = useFormData(formRef, select, { fallback: 'missing' });
			return (
				<>
					{second ? (
						<form key="second" ref={formRef}>
							<input name="name" defaultValue="Bob" />
						</form>
					) : (
						<form key="first" ref={formRef}>
							<input name="name" defaultValue="Alice" />
						</form>
					)}
					<output>{name}</output>
				</>
			);
		}

		const screen = await render(<Example second={false} />);
		const output = screen.getByRole('status');
		await expect.element(output).toHaveTextContent('Alice');
		select.mockClear();
		await screen.rerender(<Example second />);
		await expect.element(output).toHaveTextContent('Bob');
		const firstSelection = select.mock.calls.find(
			([data]) => data.get('name') === 'Bob',
		);
		expect(firstSelection?.[1]).toBeUndefined();
	});

	it('keeps the data when a new ref object points to the same form', async () => {
		function Example() {
			const [form, setForm] = useState<HTMLFormElement | null>(null);
			const name = useFormData(
				{ current: form },
				(data) => data.get('name') ?? '',
				{ fallback: 'missing' },
			);

			return (
				<form ref={setForm}>
					<input name="name" aria-label="Name" defaultValue="Alice" />
					<output>{name}</output>
				</form>
			);
		}

		const screen = await render(<Example />);
		const output = screen.getByRole('status');
		await expect.element(output).toHaveTextContent('Alice');
		await userEvent.fill(screen.getByLabelText('Name'), 'Bob');
		await expect.element(output).toHaveTextContent('Bob');
	});

	it('syncs the form value on mount', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<Form select={selector}>
				<input name="example" aria-label="Example" defaultValue="foobar" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');

		// Rendered twice: (1) default to undefined, (2) sync to "foobar"
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('foobar');
	});

	it('updates the formData when user types', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<Form select={selector}>
				<input name="example" aria-label="Example" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');
		// Input value: "f"
		await userEvent.type(input, 'f');
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('f');
		await expect.element(input).toHaveValue('f');
		// Input value: "fo"
		await userEvent.type(input, 'o');
		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(result).toHaveTextContent('fo');
		await expect.element(input).toHaveValue('fo');
		// Input value: "foo"
		await userEvent.type(input, 'o');
		await expect.element(renderCount).toHaveTextContent(5);
		await expect.element(result).toHaveTextContent('foo');
		await expect.element(input).toHaveValue('foo');

		await screen.rerender(
			<Form select={selector}>
				<input name="example" aria-label="Example" form="another" />
			</Form>,
		);

		// Form still exists, but input is associated with a different form
		// so formData.get('example') returns null, and ?? '' gives ''
		await expect.element(renderCount).toHaveTextContent(7);
		await expect.element(result).toHaveTextContent('');

		// Ignore the input value change as it is associated to a different form
		await userEvent.type(input, 'bar');
		await expect.element(renderCount).toHaveTextContent(7);
		await expect.element(result).toHaveTextContent('');
	});

	it('updates the formData when DOM updates', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<Form select={selector}>
				<input name="example" aria-label="Example" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');
		const toggleButton = screen.getByText('Toggle children');

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');
		// Hide the input
		await userEvent.click(toggleButton);
		// Rendered once: formData still exists but field gone, selector returns ""
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('');
		// Show the input again
		await userEvent.click(toggleButton);
		// Rendered once: selector still returns ""
		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(result).toHaveTextContent('');
		// Update the input value in one go
		await userEvent.fill(input, 'bar');
		await expect.element(renderCount).toHaveTextContent(5);
		await expect.element(result).toHaveTextContent('bar');
		// Hide the input again
		await userEvent.click(toggleButton);
		// Rendered twice here: (1) unmount the input, (2) useFormData re-runs with "" (field gone)
		await expect.element(renderCount).toHaveTextContent(7);
		await expect.element(result).toHaveTextContent('');
	});

	it('updates the formData when form submit', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<>
				<form id="dummy" onSubmit={(event) => event.preventDefault()} />
				<Form select={selector}>
					<input name="field" aria-label="Field" />
					<button name="example" value="test">
						Submit
					</button>
				</Form>
			</>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const submitButton = screen.getByRole('button', {
			name: 'Submit',
		});
		const input = screen.getByLabelText('Field');

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');
		await userEvent.fill(input, 'foo');
		// No re-render here as the formData did not change
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');
		// Submit the form
		await userEvent.click(submitButton);
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('test');
		// Update the input value again
		await userEvent.fill(input, 'bar');
		// Re-rendered as the formData changed (No submitter value)
		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(result).toHaveTextContent('');

		await screen.rerender(
			<>
				<form id="dummy" onSubmit={(event) => event.preventDefault()} />
				<Form select={selector}>
					<input name="field" aria-label="Field" />
					<button name="example" value="test" form="dummy">
						Submit
					</button>
				</Form>
			</>,
		);

		await expect.element(renderCount).toHaveTextContent(5);
		await expect.element(result).toHaveTextContent('');

		// Submit the form again (with a different form)
		await userEvent.click(submitButton);
		await expect.element(renderCount).toHaveTextContent(5);
		await expect.element(result).toHaveTextContent('');
	});

	it('updates the formData when form reset', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<>
				<form id="dummy" onSubmit={(event) => event.preventDefault()} />
				<Form select={selector}>
					<input name="example" aria-label="Example" defaultValue="foo" />
					<button type="reset">Reset</button>
				</Form>
			</>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');
		const resetButton = screen.getByRole('button', {
			name: 'Reset',
		});

		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('foo');
		await userEvent.fill(input, 'bar');
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('bar');
		// Reset the form
		await userEvent.click(resetButton);
		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(result).toHaveTextContent('foo');

		await screen.rerender(
			<>
				<form id="dummy" onSubmit={(event) => event.preventDefault()} />
				<Form select={selector}>
					<input name="example" aria-label="Example" defaultValue="bar" />
					<button type="reset" form="dummy">
						Reset
					</button>
				</Form>
			</>,
		);

		await expect.element(renderCount).toHaveTextContent(6);
		await expect.element(result).toHaveTextContent('bar');

		await userEvent.fill(input, 'baz');
		await expect.element(renderCount).toHaveTextContent(7);
		await expect.element(result).toHaveTextContent('baz');

		// Reset the form again (with a different form)
		// This will reset to "bar" if it resets the original form
		await userEvent.click(resetButton);
		await expect.element(renderCount).toHaveTextContent(7);
		await expect.element(result).toHaveTextContent('baz');
	});

	it('updates the formData when the "name" attribute changes', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<Form select={selector}>
				<input name="example" aria-label="Example" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');

		await userEvent.fill(input, 'foo');
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('foo');

		await screen.rerender(
			<Form select={selector}>
				<input name="something-else" aria-label="Example" />
			</Form>,
		);

		await expect.element(renderCount).toHaveTextContent(5);
		await expect.element(result).toHaveTextContent('');

		await screen.rerender(
			<Form select={selector}>
				<input name="example" aria-label="Example" />
			</Form>,
		);

		await expect.element(renderCount).toHaveTextContent(7);
		await expect.element(result).toHaveTextContent('foo');
	});

	it('updates the formData when the "form" attribute changes', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<>
				<form id="dummy" />
				<Form select={selector}>
					<input name="example" aria-label="Example" />
				</Form>
			</>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');

		await userEvent.fill(input, 'foo');
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('foo');

		await screen.rerender(
			<>
				<form id="dummy" />
				<Form select={selector}>
					<input name="example" aria-label="Example" form="dummy" />
				</Form>
			</>,
		);

		// Rendered twice here: (1) update the form attribute, (2) useFormData re-runs
		await expect.element(renderCount).toHaveTextContent(5);
		await expect.element(result).toHaveTextContent('');
	});

	it('updates the formData when the input is updated by `control.change()`', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);

		function CustomInput({
			name,
			...props
		}: Omit<React.HTMLProps<HTMLInputElement>, 'defaultValue'> & {
			defaultValue?: string | string[];
		}) {
			const control = useControl({
				defaultValue: props.defaultValue,
			});

			return (
				<>
					{/* Base input */}
					<input ref={control.register} name={name} />
					{/* Control input */}
					<input
						{...props}
						value={control.value ?? ''}
						onChange={(event) => control.change(event.target.value)}
					/>
				</>
			);
		}

		const screen = await render(
			<Form select={selector}>
				<CustomInput name="example" aria-label="Example" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');
		// Input value: "f"
		await userEvent.type(input, 'f');
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('f');
		await expect.element(input).toHaveValue('f');
		// Input value: "fo"
		await userEvent.type(input, 'o');
		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(result).toHaveTextContent('fo');
		await expect.element(input).toHaveValue('fo');
		// Input value: "foo"
		await userEvent.type(input, 'o');
		await expect.element(renderCount).toHaveTextContent(5);
		await expect.element(result).toHaveTextContent('foo');
		await expect.element(input).toHaveValue('foo');
	});

	it('updates the formData when an update intent is dispatched', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<ConformForm select={selector} updateValue={{ example: 'foobar' }}>
				<input name="example" aria-label="Example" />
			</ConformForm>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');
		const updateButton = screen.getByRole('button', {
			name: 'Update',
		});

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');
		await expect.element(input).toHaveValue('');

		// Update the form
		await userEvent.click(updateButton);
		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(input).toHaveValue('foobar');
		await expect.element(result).toHaveTextContent('foobar');
	});

	it('updates the formData when a reset intent is dispatched', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<ConformForm select={selector} defaultValue={{ example: 'foobar' }}>
				<input name="example" aria-label="Example" />
			</ConformForm>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');
		const resetButton = screen.getByRole('button', {
			name: 'Reset',
		});

		// Rendered twice: (1) default to undefined, (2) sync to ""
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('');
		await expect.element(input).toHaveValue('');

		// Reset the form
		await userEvent.click(resetButton);
		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(input).toHaveValue('foobar');
		await expect.element(result).toHaveTextContent('foobar');
	});

	it('allows selecting files only if options.acceptFiles is true', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) =>
				formData.get('file') ?? 'no file input',
		);
		const screen = await render(
			<Form select={selector} acceptFiles>
				<input type="file" name="file" aria-label="File" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('File');

		// FIXME: Why does it rendered three times?
		// 1. Initial render, 2. useFormData syncs the formData, 3. ???
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('<empty file>');

		const file = new File(['content'], 'example.txt', { type: 'text/plain' });
		await userEvent.upload(input, file);

		await expect.element(renderCount).toHaveTextContent(4);
		await expect.element(result).toHaveTextContent(file.name);

		selector.mockClear();
		await screen.rerender(
			<Form select={selector} acceptFiles={false}>
				<input type="file" name="file" aria-label="File" />
			</Form>,
		);

		await expect.element(renderCount).toHaveTextContent(6);
		expect(selector.mock.calls[0]?.[0]).toBeInstanceOf(URLSearchParams);
		// It no longer returns a file object but the string representation
		// Should this throw an error instead?
		await expect.element(result).toHaveTextContent('[object File]');
	});

	it('re-renders only if the derived value changes', async () => {
		const selector = vi.fn((formData: FormData | URLSearchParams) =>
			formData.get('email')?.toString().includes('@') ? 'valid' : 'invalid',
		);
		const screen = await render(
			<Form select={selector}>
				<input name="email" aria-label="Email" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Email');

		// Rendered twice: (1) default to undefined, (2) sync to "invalid"
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('invalid');

		await userEvent.type(input, 'test');
		await expect.element(renderCount).toHaveTextContent(2);
		await expect.element(result).toHaveTextContent('invalid');

		await userEvent.type(input, '@');
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('valid');

		await userEvent.type(input, 'example.com');
		await expect.element(renderCount).toHaveTextContent(3);
		await expect.element(result).toHaveTextContent('valid');
	});

	it('avoids extra render when fallback matches initial form state', async () => {
		const selector = vi.fn(
			(formData: FormData | URLSearchParams) => formData.get('example') ?? '',
		);
		const screen = await render(
			<Form select={selector} fallback="">
				<input name="example" aria-label="Example" />
			</Form>,
		);

		const result = screen.getByTestId('result');
		const renderCount = screen.getByTestId('count');
		const input = screen.getByLabelText('Example');

		// With fallback: only 1 render! ("" -> "" is the same value)
		// The fallback matches what the selector returns for an empty form,
		// so there's no state change and no extra render.
		await expect.element(renderCount).toHaveTextContent(1);
		await expect.element(result).toHaveTextContent('');

		// Typing still works as expected - each character is a new render
		await userEvent.type(input, 'hello');
		await expect.element(renderCount).toHaveTextContent(6);
		await expect.element(result).toHaveTextContent('hello');
	});
});
