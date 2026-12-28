/// <reference types="@vitest/browser/matchers" />
// PROTOTYPE: tests for the framework-free core (future/core.ts)
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { startTransition, useState } from 'react';
import { parseSubmission, report } from '@conform-to/dom/future';
import { DEFAULT_INTENT_NAME } from '../../conform-dom/future/base';
import {
	type CreateFormOptions,
	createControl,
	createForm,
	subscribeFormData,
	toFormEntries,
} from '@conform-to/dom/future';
import { createIntentDispatcher } from '../../conform-dom/future/dom';
import { useForm } from '../future';

const cleanups: Array<() => void> = [];

afterEach(() => {
	while (cleanups.length > 0) {
		cleanups.pop()?.();
	}
});

/**
 * The plain-DOM setup from the plan (section 3), with the page update
 * reduced to `updateInputs`. Tests read errors through `getFormMetadata`.
 */
type Signup = { email: string; name: string };

function setup(options: CreateFormOptions<Signup, string[], Signup>) {
	const container = document.createElement('div');
	const form = createForm(() => container.querySelector('form'), options);
	const controller = new AbortController();
	const actions: Array<{ type: string }> = [];
	const submits: Array<NonNullable<ReturnType<typeof form.handleSubmit>>> = [];
	const prevented: boolean[] = [];
	let state = form.initializeState();
	const fields = form.getFormMetadata(state).getFieldset<Signup>();

	// The first render puts the default values in the markup, as a server would
	container.innerHTML = `
		<form>
			<input name="email" value="${fields.email.defaultValue}" />
			<input name="name" value="${fields.name.defaultValue}" />
			<button>Submit</button>
		</form>
	`;
	document.body.append(container);

	const formElement = container.querySelector('form')!;

	form.updateInputs(state);
	form.subscribe(
		(action) => {
			actions.push(action);
			state = form.updateState(state, action);
			form.updateInputs(state);
		},
		{ signal: controller.signal },
	);
	formElement.addEventListener('submit', (event) => {
		const submit = form.handleSubmit(event);

		prevented.push(event.defaultPrevented);
		// Never navigate in tests
		event.preventDefault();

		if (submit) {
			submits.push(submit);
		}
	});
	formElement.addEventListener('input', (event) =>
		form.handleInput(event, state),
	);
	formElement.addEventListener('focusout', (event) =>
		form.handleBlur(event, state),
	);

	cleanups.push(() => {
		controller.abort();
		container.remove();
	});

	return {
		form,
		formElement,
		email: formElement.elements.namedItem('email') as HTMLInputElement,
		name: formElement.elements.namedItem('name') as HTMLInputElement,
		intent: createIntentDispatcher(formElement, DEFAULT_INTENT_NAME) as any,
		actions,
		submits,
		prevented,
		controller,
		get state() {
			return state;
		},
		errors(name: string) {
			return form.getFormMetadata(state).getFieldset<Record<string, any>>()[
				name
			]?.errors;
		},
	};
}

function validateEmail({ payload, error }: any) {
	if (!payload.email) {
		error.fieldErrors.email = ['Required'];
	}

	return error;
}

describe('createForm: plain DOM', () => {
	it('validates on blur and stops a submission with client errors', async () => {
		const form = setup({
			shouldValidate: 'onBlur',
			onValidate: validateEmail,
		});

		form.email.focus();
		form.email.blur();

		expect(form.errors('email')).toEqual(['Required']);
		expect(form.actions.map((action) => action.type)).toEqual(['client']);

		form.formElement.requestSubmit();

		expect(form.prevented.at(-1)).toBe(true);
		expect(form.submits).toHaveLength(0);
		// The default onError focuses the first invalid field
		expect(document.activeElement).toBe(form.email);
	});

	it('returns the submit context and applies `update()`', async () => {
		const form = setup({ onValidate: validateEmail });

		await userEvent.fill(form.email, 'a@example.com');
		form.formElement.requestSubmit();

		expect(form.prevented.at(-1)).toBe(false);
		expect(form.submits).toHaveLength(1);
		expect(form.submits[0]?.formData.get('email')).toBe('a@example.com');

		form.name.focus();
		form.submits[0]?.update({
			error: { fieldErrors: { email: ['Taken'] } },
		});

		expect(form.errors('email')).toEqual(['Taken']);
		expect(form.actions.at(-1)?.type).toBe('server');
		expect(document.activeElement).toBe(form.email);
	});

	it('ignores `update()` and `handleResult()` once the user typed after submitting', async () => {
		const form = setup({ onValidate: validateEmail });

		await userEvent.fill(form.email, 'a@example.com');
		form.formElement.requestSubmit();

		const result = report(parseSubmission(new FormData(form.formElement)), {
			error: { fieldErrors: { email: ['Taken'] } },
		});

		await userEvent.type(form.email, 'x');
		const count = form.actions.length;

		form.submits[0]?.update({
			error: { fieldErrors: { email: ['Taken'] } },
		});

		expect(form.actions).toHaveLength(count);
		expect(form.form.handleResult(result)).toBeUndefined();
		// The same answer when asked again, e.g. a render React redoes
		expect(form.form.handleResult(result)).toBeUndefined();
		// The stale result cleared the pending submission, so a later result that
		// doesn't answer a new submission is applied (12.2, option 2)
		expect(form.form.handleResult({ ...result })).toBeDefined();
	});

	it('writes intent values and resets into the inputs', async () => {
		const form = setup({
			defaultValue: { email: 'default@example.com', name: 'Default' },
		});

		expect(form.email.value).toBe('default@example.com');

		form.intent.update({ name: 'email', value: 'new@example.com' });

		expect(form.email.value).toBe('new@example.com');

		await userEvent.fill(form.name, 'Typed');
		form.intent.reset();

		expect(form.email.value).toBe('default@example.com');
		expect(form.name.value).toBe('Default');

		// A synchronous subscriber already put the value on the page,
		// so the next submission reads the inputs again
		await userEvent.fill(form.name, 'After reset');
		form.formElement.requestSubmit();

		expect(form.submits.at(-1)?.formData.get('name')).toBe('After reset');
	});

	it('cancels async validation when the last subscriber leaves', async () => {
		let resolve: (error: any) => void = () => {};
		const form = setup({
			onValidate() {
				return new Promise((r) => {
					resolve = r;
				});
			},
		});

		form.formElement.requestSubmit();
		expect(form.prevented.at(-1)).toBe(true);

		// The only subscriber leaves, then a new one arrives (StrictMode does this)
		form.controller.abort();

		const listener = vi.fn();

		cleanups.push(form.form.subscribe(listener));
		resolve({ formErrors: null, fieldErrors: { email: ['Late'] } });
		await new Promise((r) => setTimeout(r, 10));

		expect(listener).not.toHaveBeenCalled();
	});

	it('drops a result for a submission sent before the form started over (12.6)', async () => {
		const form = setup({ onValidate: validateEmail });

		await userEvent.fill(form.email, 'a@example.com');
		form.formElement.requestSubmit();

		const result = report(parseSubmission(new FormData(form.formElement)), {
			error: { fieldErrors: { email: ['Taken'] } },
		});
		// e.g. React's `key` option changed before the result arrived
		const fresh = form.form.initializeState({ lastState: form.state });
		const action = form.form.handleResult(result);

		expect(action).toBeDefined();
		expect(form.form.updateState(fresh, action!)).toBe(fresh);
		// The state the submission came from still takes it
		expect(form.form.updateState(form.state, action!)).not.toBe(form.state);
	});

	it('treats the initial `lastResult` as answered', () => {
		const lastResult = report(parseSubmission(new URLSearchParams('email=')), {
			error: { fieldErrors: { email: ['Taken'] } },
		});
		const form = setup({ lastResult });

		expect(form.errors('email')).toEqual(['Taken']);
		// An adapter that hands every result to `handleResult` doesn't apply it twice
		expect(form.form.handleResult(lastResult)).toBeUndefined();
	});
});

/**
 * A fieldset control whose library updates the hidden inputs in place, as Vue
 * and Lit do: setting `defaultValue` on an untouched input also sets its value.
 */
function setupFieldset(options: { async?: boolean } = {}) {
	const container = document.createElement('div');

	container.innerHTML = `<form><fieldset name="address" hidden></fieldset></form>`;
	document.body.append(container);

	const formElement = container.querySelector('form')!;
	const fieldset = formElement.querySelector('fieldset')!;
	const controller = new AbortController();
	const rendered: unknown[] = [];
	const control = createControl(
		{
			defaultValue: { city: 'Paris', zip: '75001' },
			parse: (payload) => payload as { city: string; zip: string },
		},
		{
			flush(update) {
				update();

				return options.async ? Promise.resolve().then(render) : render();
			},
		},
	);

	function render() {
		const snapshot = control.getSnapshot();

		for (const [name, value] of toFormEntries(snapshot.defaultValue, {
			name: 'address',
		})) {
			let input = fieldset.querySelector<HTMLInputElement>(
				`input[name="${name}"]`,
			);

			if (!input) {
				input = document.createElement('input');
				input.name = name;
				fieldset.append(input);
			}

			input.defaultValue = value;
		}

		// What a custom input bound to the payload would show
		rendered.push(snapshot.payload);
	}

	render();
	control.register(fieldset);
	cleanups.push(() => {
		controller.abort();
		container.remove();
	});

	return {
		control,
		formElement,
		fieldset,
		rendered,
		signal: controller.signal,
		zip: () =>
			formElement.querySelector<HTMLInputElement>('[name="address.zip"]')
				?.value,
	};
}

describe('createControl: plain DOM', () => {
	it('shows the new value while rendering a change, and tells form data subscribers', async () => {
		const { control, formElement, rendered, signal, zip } = setupFieldset();
		const data: unknown[] = [];

		subscribeFormData(
			formElement,
			(formData) => data.push(formData?.get('address.zip')),
			{ signal },
		);

		control.change({ city: 'Paris', zip: '75002' });

		expect(rendered.at(-1)).toEqual({ city: 'Paris', zip: '75002' });
		expect(zip()).toBe('75002');
		await expect.poll(() => data.at(-1)).toBe('75002');
	});

	it('dispatches every change when the library renders later', async () => {
		const { control, fieldset, signal, zip } = setupFieldset({ async: true });
		const events: string[] = [];

		// A view layer subscribes to re-render; that also starts watching events
		control.subscribe(() => {}, { signal });

		fieldset.addEventListener('input', (event) => {
			if (event.target === fieldset) {
				events.push(zip() ?? '');
			}
		});

		await control.change({ city: 'Paris', zip: '1' });
		// Right after the first change's events, before any timer runs
		await control.change({ city: 'Paris', zip: '12' });

		expect(events).toEqual(['1', '12']);
	});
});

describe('createForm: React adapter', () => {
	it('keeps a `lastResult` from a transition that an urgent update interrupts (test 1)', async () => {
		let setResult: (result: any) => void = () => {};
		let interruptOnce: (() => void) | null = null;

		function Slow() {
			const start = performance.now();
			const interrupt = interruptOnce;

			if (interrupt) {
				interruptOnce = null;
				// Runs once React yields this render: an urgent update arrives
				queueMicrotask(interrupt);
			}

			while (performance.now() - start < 20) {
				// Burn time so React yields before committing the transition
			}

			return null;
		}

		function Form(props: { lastResult: any; count: number }) {
			const { form, fields } = useForm({
				lastResult: props.lastResult,
				onValidate: () => undefined,
				onSubmit(event) {
					event.preventDefault();
				},
			});

			return (
				<form {...form.props}>
					<input name="name" defaultValue="raw" />
					<output aria-label="status">{fields.name?.errors?.join(',')}</output>
					<span>{props.count}</span>
					<button>Submit</button>
				</form>
			);
		}

		function Parent() {
			const [result, setState] = useState<any>(null);
			const [count, setCount] = useState(0);
			setResult = (next) => startTransition(() => setState(next));

			return (
				<>
					<button type="button" onClick={() => setCount((c) => c + 1)}>
						Bump
					</button>
					<Form lastResult={result} count={count} />
					{result
						? Array.from({ length: 15 }, (_, index) => <Slow key={index} />)
						: null}
				</>
			);
		}

		const screen = await render(<Parent />);
		const formElement = screen.container.querySelector('form')!;
		const bump = screen.container.querySelector('button')!;
		const submission = parseSubmission(new FormData(formElement));

		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		interruptOnce = () => bump.click();
		setResult(
			report(submission, {
				error: { fieldErrors: { name: ['server error'] } },
			}),
		);

		await expect
			.element(screen.getByLabelText('status'))
			.toHaveTextContent('server error');
	});

	it("marks React's event as prevented when Conform stops the submission (test 9)", async () => {
		const seen: boolean[] = [];

		function Form() {
			const { form } = useForm({ onValidate: validateEmail });

			return (
				<form
					{...form.props}
					onSubmit={(event) => {
						form.props.onSubmit(event);
						// What React Router's <Form> checks after calling `onSubmit`
						seen.push(event.defaultPrevented);
						event.preventDefault();
					}}
				>
					<input name="email" />
					<button>Submit</button>
				</form>
			);
		}

		const screen = await render(<Form />);

		await userEvent.click(screen.getByRole('button'));
		await userEvent.fill(screen.getByRole('textbox'), 'a@example.com');
		await userEvent.click(screen.getByRole('button'));

		expect(seen).toEqual([true, false]);
	});

	it('calls onError once for a new `lastResult`, after the page updated, and not for a result loaded with the page (test 10)', async () => {
		const calls: Array<{ value: string; focused: boolean }> = [];
		let setResult: (result: any) => void = () => {};

		function Form(props: { initialResult: any }) {
			const [lastResult, setLastResult] = useState(props.initialResult);
			const { form } = useForm({
				lastResult,
				onValidate: () => undefined,
				onError({ formElement }) {
					const input = formElement.elements.namedItem(
						'email',
					) as HTMLInputElement;

					calls.push({
						value: input.value,
						focused: document.activeElement === input,
					});
				},
			});

			setResult = setLastResult;

			return (
				<form {...form.props}>
					<input name="email" />
					<button>Submit</button>
				</form>
			);
		}

		const submission = parseSubmission(new URLSearchParams('email=loaded'));
		const screen = await render(
			<Form
				initialResult={report(submission, {
					error: { fieldErrors: { email: ['Taken'] } },
				})}
			/>,
		);

		expect(calls).toEqual([]);

		setResult(
			report(parseSubmission(new URLSearchParams('email=raw')), {
				error: { fieldErrors: { email: ['Still taken'] } },
				targetValue: { email: 'normalized' },
			}),
		);

		await expect.poll(() => calls).toHaveLength(1);
		// The target value is already in the input when onError runs
		expect(calls[0]?.value).toBe('normalized');
		await expect.element(screen.getByRole('textbox')).toHaveValue('normalized');
	});
});
