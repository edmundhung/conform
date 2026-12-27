import { test, describe, it, expect, vi, type TestContext } from 'vitest';
import { userEvent } from 'vitest/browser';
import {
	dispatchInternalUpdateEvent,
	updateField,
	createGlobalFormsObserver,
	change,
	focus,
	blur,
	requestSubmit,
	requestIntent,
	createFileList,
	isFieldElement,
	isGlobalInstance,
} from '../dom';

describe('updateField', () => {
	it('supports text input', () => {
		const input = document.createElement('input');
		input.type = 'text';

		const changed1 = updateField(input, {
			value: 'foo',
			defaultValue: 'foo',
		});
		expect(input.value).toBe('foo');
		expect(input.defaultValue).toBe('foo');
		expect(changed1).toBe(true);

		const changed2 = updateField(input, {
			value: null,
		});

		expect(input.value).toBe('');
		expect(input.defaultValue).toBe('foo');
		expect(changed2).toBe(true);

		const changed3 = updateField(input, {
			value: '',
		});
		expect(input.value).toBe('');
		expect(changed3).toBe(false);

		const changed4 = updateField(input, {
			defaultValue: 'bar',
		});
		expect(input.value).toBe('');
		expect(input.defaultValue).toBe('bar');
		expect(changed4).toBe(false);
	});

	it('preserves existing value when value option is undefined', () => {
		const input = document.createElement('input');
		input.type = 'text';
		input.value = 'existing value';
		input.defaultValue = 'existing default';

		// Only pass defaultValue, not value - should preserve input.value
		const changed = updateField(input, {
			defaultValue: 'new default',
		});

		expect(input.value).toBe('existing value');
		expect(input.defaultValue).toBe('new default');
		expect(changed).toBe(false);

		// Passing no options should preserve both
		const changed2 = updateField(input, {});

		expect(input.value).toBe('existing value');
		expect(input.defaultValue).toBe('new default');
		expect(changed2).toBe(false);
	});

	it('supports checkbox', () => {
		const input = document.createElement('input');
		input.type = 'checkbox';
		input.checked = false;

		const changed1 = updateField(input, {
			value: 'on',
		});

		expect(input.checked).toBe(true);
		expect(changed1).toBe(true);

		input.value = 'test';
		input.checked = false;
		const changed2 = updateField(input, {
			value: 'test',
			defaultValue: 'test',
		});
		expect(input.checked).toBe(true);
		expect(input.defaultChecked).toBe(true);
		expect(changed2).toBe(true);

		const changed3 = updateField(input, { value: null });
		expect(input.checked).toBe(false);
		expect(input.defaultChecked).toBe(true);
		expect(changed3).toBe(true);

		const changed4 = updateField(input, { value: '' });
		expect(input.checked).toBe(false);
		expect(changed4).toBe(false);

		const changed5 = updateField(input, { defaultValue: '' });
		expect(input.checked).toBe(false);
		expect(input.defaultChecked).toBe(false);
		expect(changed5).toBe(false);
	});

	it('supports radio button', () => {
		const input = document.createElement('input');
		input.type = 'radio';
		input.checked = false;

		const changed1 = updateField(input, { value: 'on' });

		expect(input.checked).toBe(true);
		expect(changed1).toBe(true);

		input.value = 'test';
		input.checked = false;
		const changed2 = updateField(input, {
			value: 'test',
			defaultValue: 'test',
		});
		expect(input.checked).toBe(true);
		expect(input.defaultChecked).toBe(true);
		expect(changed2).toBe(true);

		const changed3 = updateField(input, { value: null });
		expect(input.checked).toBe(false);
		expect(input.defaultChecked).toBe(true);
		expect(changed3).toBe(true);

		const changed4 = updateField(input, { value: '' });
		expect(input.checked).toBe(false);
		expect(changed4).toBe(false);

		const changed5 = updateField(input, { defaultValue: '' });
		expect(input.checked).toBe(false);
		expect(input.defaultChecked).toBe(false);
		expect(changed5).toBe(false);
	});

	it('supports file input', () => {
		const input = document.createElement('input');
		input.type = 'file';

		const emptyFile = new File([], '');
		const file = new File(['hello world'], 'example.txt', {
			type: 'text/plain',
		});

		const changed1 = updateField(input, { value: file });

		expect(input.files?.[0]).toEqual(file);
		expect(input.files?.length).toBe(1);
		expect(changed1).toBe(true);

		input.multiple = true;

		const file2 = new File(['SELECT * FROM users;'], 'example2.sql', {
			type: 'text/plain',
		});
		const changed2 = updateField(input, { value: [file, file2] });

		expect(input.files?.[0]).toEqual(file);
		expect(input.files?.[1]).toEqual(file2);
		expect(input.files?.length).toBe(2);
		expect(changed2).toBe(true);

		const changed3 = updateField(input, { value: null });
		expect(input.files?.length).toBe(0);
		expect(changed3).toBe(true);

		const changed4 = updateField(input, {
			value: createFileList([file, file2]),
		});
		expect(input.files?.[0]).toEqual(file);
		expect(input.files?.[1]).toEqual(file2);
		expect(input.files?.length).toBe(2);
		expect(changed4).toBe(true);

		const changed5 = updateField(input, { value: null });
		expect(input.files?.length).toBe(0);
		expect(changed5).toBe(true);

		const changed6 = updateField(input, { value: emptyFile });
		expect(input.files?.length).toBe(0);
		expect(changed6).toBe(false);
	});

	it('supports select', () => {
		const select = document.createElement('select');
		const emptyOption = document.createElement('option');
		emptyOption.value = '';
		const option1 = document.createElement('option');
		option1.value = 'option1';
		const option2 = document.createElement('option');
		option2.value = 'option2';

		select.append(emptyOption, option1, option2);

		const changed1 = updateField(select, { value: 'option2' });
		expect(select.selectedIndex).toBe(2);
		expect(changed1).toBe(true);

		const changed2 = updateField(select, { value: null });
		expect(select.selectedIndex).toBe(-1);
		expect(changed2).toBe(true);

		select.multiple = true;
		const changed3 = updateField(select, { value: ['option1', 'option2'] });
		expect(select.options.item(0)?.selected).toBe(false);
		expect(select.options.item(1)?.selected).toBe(true);
		expect(select.options.item(2)?.selected).toBe(true);
		expect(select.options.length).toBe(3);
		expect(changed3).toBe(true);

		const changed4 = updateField(select, {
			value: ['option3', 'option1'],
			defaultValue: ['option3', 'option1'],
		});
		expect(select.options.item(0)?.selected).toBe(false);
		expect(select.options.item(1)?.selected).toBe(true);
		expect(select.options.item(2)?.selected).toBe(false);
		expect(select.options.item(3)?.selected).toBe(true);
		expect(select.options.item(0)?.defaultSelected).toBe(false);
		expect(select.options.item(1)?.defaultSelected).toBe(true);
		expect(select.options.item(2)?.defaultSelected).toBe(false);
		expect(select.options.item(3)?.defaultSelected).toBe(true);
		expect(select.options.length).toBe(4);
		expect(changed4).toBe(true);

		const changed5 = updateField(select, { value: null });
		expect(select.options.item(0)?.selected).toBe(false);
		expect(select.options.item(1)?.selected).toBe(false);
		expect(select.options.item(2)?.selected).toBe(false);
		expect(select.options.item(3)?.selected).toBe(false);
		expect(select.options.item(0)?.defaultSelected).toBe(false);
		expect(select.options.item(1)?.defaultSelected).toBe(true);
		expect(select.options.item(2)?.defaultSelected).toBe(false);
		expect(select.options.item(3)?.defaultSelected).toBe(true);
		expect(changed5).toBe(true);

		const changed6 = updateField(select, { value: [] });
		expect(select.options.item(0)?.selected).toBe(false);
		expect(select.options.item(1)?.selected).toBe(false);
		expect(select.options.item(2)?.selected).toBe(false);
		expect(select.options.item(3)?.selected).toBe(false);
		expect(changed6).toBe(false);
	});

	it('supports textarea', () => {
		const textarea = document.createElement('textarea');

		const changed1 = updateField(textarea, {
			value: 'hello world',
			defaultValue: 'hello world',
		});
		expect(textarea.value).toBe('hello world');
		expect(textarea.defaultValue).toBe('hello world');
		expect(changed1).toBe(true);

		const changed2 = updateField(textarea, { value: null });
		expect(textarea.value).toBe('');
		expect(textarea.defaultValue).toBe('hello world');
		expect(changed2).toBe(true);

		const changed3 = updateField(textarea, { value: '' });
		expect(textarea.value).toBe('');
		expect(changed3).toBe(false);

		const changed4 = updateField(textarea, { defaultValue: 'foo' });
		expect(textarea.value).toBe('');
		expect(textarea.defaultValue).toBe('foo');
		expect(changed4).toBe(false);
	});
});

describe('createFileList', () => {
	it('creates a file list that can update the value of a file input', () => {
		const file1 = new File(['hello world'], 'example.txt', {
			type: 'text/plain',
		});
		const file2 = new File(['SELECT * FROM users;'], 'example2.sql', {
			type: 'text/plain',
		});

		const fileList = createFileList([file1, file2]);

		expect(fileList).toBeInstanceOf(FileList);
		expect(fileList[0]).toEqual(file1);
		expect(fileList[1]).toEqual(file2);
		expect(fileList.length).toBe(2);

		const input = document.createElement('input');
		input.type = 'file';
		input.files = fileList;

		expect(input.files[0]).toEqual(file1);
		expect(input.files[1]).toEqual(file2);
		expect(input.files.length).toBe(2);
	});
});

describe('createGlobalFormsObserver', () => {
	function recordErrors(ctx: TestContext, ...expected: Error[]) {
		const errors: unknown[] = [];
		const onError = (event: ErrorEvent) => {
			if (expected.includes(event.error)) {
				event.preventDefault();
				errors.push(event.error);
			}
		};
		window.addEventListener('error', onError);
		ctx.onTestFinished(() => window.removeEventListener('error', onError));
		return errors;
	}

	it('listens to input event', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const textarea = document.createElement('textarea');

		form.append(input, textarea);
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));

		await userEvent.type(input, 'example');
		expect(formListener).toBeCalledWith({
			type: 'input',
			target: form,
		});
		expect(fieldListener).toBeCalledWith({
			type: 'input',
			target: input,
		});
	});

	it('batches input notifications for one form without delaying field updates', (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const other = document.createElement('form');
		const input = document.createElement('input');
		const sibling = document.createElement('input');
		form.append(input);
		other.append(sibling);
		document.body.append(form, other);
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
			other.remove();
		});

		const forms: HTMLFormElement[] = [];
		const fieldListener = vi.fn();
		observer.onFormUpdate(({ target }) => forms.push(target));
		observer.onFieldUpdate(fieldListener);

		observer.batchInputs(form, () => {
			change(input, 'first');
			observer.batchInputs(form, () => change(input, 'second'));
			change(sibling, 'other');
			expect(fieldListener).toHaveBeenCalledTimes(3);
			expect(forms).toEqual([other]);
		});
		expect(forms).toEqual([other, form]);

		observer.batchInputs(form, () => change(input, 'second'));
		expect(forms).toEqual([other, form]);
	});

	it('notifies later fields and the form when a field listener throws', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		form.append(input);
		document.body.append(form);

		const failure = new Error('Field listener failed');
		const errors = recordErrors(ctx, failure);
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		const updates: string[] = [];
		observer.onFieldUpdate(() => {
			throw failure;
		});
		observer.onFieldUpdate(() => updates.push(`field:${input.value}`));
		observer.onFormUpdate(() => updates.push(`form:${input.value}`));

		change(input, 'native');
		observer.batchInputs(form, () => change(input, 'batched'));
		expect(updates).toEqual([
			'field:native',
			'form:native',
			'field:batched',
			'form:batched',
		]);
		await Promise.resolve();
		expect(errors).toEqual([failure, failure]);
	});

	it('reports listener errors without interrupting a batch or hiding an update error', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		form.append(input);
		document.body.append(form);
		const listenerError = new Error('Listener failed');
		const updateError = new Error('Update failed');
		const errors = recordErrors(ctx, listenerError);
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		const values: string[] = [];
		const unsubscribe = observer.onFormUpdate(() => {
			throw listenerError;
		});
		observer.onFormUpdate(() => values.push(input.value));

		observer.batchInputs(form, () => {
			change(input, 'first');
			change(input, 'second');
		});
		expect(values).toEqual(['second']);
		expect(errors).toEqual([]);
		await Promise.resolve();
		expect(errors).toEqual([listenerError]);

		function failUpdate(value: string) {
			observer.batchInputs(form, () => {
				change(input, value);
				throw updateError;
			});
		}

		expect(() => failUpdate('partial')).toThrow(updateError);
		expect(values).toEqual(['second', 'partial']);
		await Promise.resolve();
		expect(errors).toEqual([listenerError, listenerError]);

		unsubscribe();
		expect(() => failUpdate('final')).toThrow(updateError);
		expect(values).toEqual(['second', 'partial', 'final']);
		await Promise.resolve();
		expect(errors).toEqual([listenerError, listenerError]);
	});

	it('keeps notifying other forms and fields when a mutation listener fails', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const first = document.createElement('form');
		const second = document.createElement('form');
		document.body.append(first, second);

		ctx.onTestFinished(() => {
			observer.dispose();
			first.remove();
			second.remove();
		});

		const formError = new Error('Form listener failed');
		const fieldError = new Error('Field listener failed');
		const errors = recordErrors(ctx, formError, fieldError);
		const input = document.createElement('input');
		const sibling = document.createElement('input');
		const updates: Element[] = [];
		observer.onFormUpdate(({ target }) => {
			if (target === first) {
				throw formError;
			}
		});
		observer.onFormUpdate(({ target }) => updates.push(target));
		observer.onFieldUpdate(({ target }) => {
			if (target === input) {
				throw fieldError;
			}
		});
		observer.onFieldUpdate(({ target }) => updates.push(target));

		first.append(input);
		second.append(sibling);
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(updates).toEqual([first, second, input, sibling]);
		expect(errors).toEqual([formError, fieldError]);
	});

	it('listens to reset event', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const textarea = document.createElement('textarea');
		const resetButton = document.createElement('button');
		resetButton.type = 'reset';
		form.append(input, textarea, resetButton);
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));

		await userEvent.click(resetButton);
		await vi.waitFor(() => {
			expect(formListener).toBeCalledWith({
				type: 'reset',
				target: form,
			});
			expect(fieldListener).toBeCalledWith({
				type: 'reset',
				target: input,
			});
		});
	});

	it('ignores canceled reset events', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const resetButton = document.createElement('button');
		resetButton.type = 'reset';
		form.append(input, resetButton);
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		const resetHandler = (event: Event) => event.preventDefault();
		form.addEventListener('reset', resetHandler);
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));
		ctx.onTestFinished(() => form.removeEventListener('reset', resetHandler));
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		await userEvent.click(resetButton);
		// Let the observer's next-tick reset callback run before checking that it
		// returned early for the canceled event.
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(formListener).not.toBeCalled();
		expect(fieldListener).not.toBeCalled();
	});

	it('listens to reset events that other listeners stop', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const resetButton = document.createElement('button');
		resetButton.type = 'reset';
		form.append(input, resetButton);
		document.body.append(form);

		const formListener = vi.fn();
		const resetHandler = (event: Event) => event.stopPropagation();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		// Stopping the event on the window capture phase keeps it from every other node
		window.addEventListener('reset', resetHandler, true);
		ctx.onTestFinished(() =>
			window.removeEventListener('reset', resetHandler, true),
		);
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		await userEvent.click(resetButton);
		await vi.waitFor(() => {
			expect(formListener).toBeCalledWith({
				type: 'reset',
				target: form,
			});
		});
	});

	it('runs reset updates once the reset is done, before other listeners', async (ctx) => {
		const calls: string[] = [];
		const observer = createGlobalFormsObserver({
			batchResetUpdates(updates) {
				calls.push('batch:start');
				updates();
				calls.push('batch:end');
			},
		});
		const form = document.createElement('form');
		const input = document.createElement('input');
		input.defaultValue = 'default';
		form.append(input);
		document.body.append(form);

		ctx.onTestFinished(
			observer.onFormUpdate((event) => {
				calls.push(`form:${event.type}:${input.value}`);
			}),
		);
		ctx.onTestFinished(
			observer.onFormReset((event) => {
				calls.push(`prepare:${event.target === form}:${input.value}`);

				return () => {
					calls.push(`update:${input.value}`);
				};
			}),
		);
		// A callback without an update is skipped
		ctx.onTestFinished(observer.onFormReset(() => {}));
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		input.value = 'changed';
		form.reset();

		expect(calls).toEqual(['prepare:true:changed']);
		await vi.waitFor(() => {
			expect(calls).toEqual([
				'prepare:true:changed',
				'batch:start',
				'update:default',
				'batch:end',
				'form:reset:default',
			]);
		});
	});

	it('notifies once after every pending reset of a form', async (ctx) => {
		const calls: string[] = [];
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		document.body.append(form);

		let resets = 0;
		const cancelReset = (event: Event) => event.preventDefault();
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
		ctx.onTestFinished(
			observer.onFormUpdate((event) => {
				calls.push(`notify:${event.type}`);
			}),
		);
		ctx.onTestFinished(
			observer.onFormReset(() => {
				const id = ++resets;

				return () => {
					calls.push(`update:${id}`);
				};
			}),
		);
		ctx.onTestFinished(() => {
			form.removeEventListener('reset', cancelReset);
			observer.dispose();
			form.remove();
		});

		// Listeners read the form only after the updates of both resets
		form.reset();
		form.reset();
		await settle();
		expect(calls).toEqual(['update:1', 'update:2', 'notify:reset']);

		// A canceled last reset still reports the earlier one
		calls.length = 0;
		form.reset();
		form.addEventListener('reset', cancelReset, { once: true });
		form.reset();
		await settle();
		expect(calls).toEqual(['update:3', 'notify:reset']);
	});

	it('keeps reporting resets when reset callbacks throw', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		document.body.append(form);

		const error = new Error('reset callback failed');
		// The browser reports errors thrown in listeners and timers on the window
		const ignoreError = (event: ErrorEvent) => {
			if (event.error === error) {
				event.preventDefault();
			}
		};
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
		const formListener = vi.fn();
		const update = vi.fn();
		window.addEventListener('error', ignoreError);
		ctx.onTestFinished(() => window.removeEventListener('error', ignoreError));
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		// A callback throws while the reset event is dispatched. The callbacks
		// after it still prepare their updates.
		const removeThrowingCallback = observer.onFormReset(() => {
			throw error;
		});
		const removeCallback = observer.onFormReset(() => update);
		form.reset();
		await settle();
		expect(update).toBeCalledTimes(1);
		expect(formListener).toBeCalledTimes(1);

		// Later resets of the same form are still reported
		removeThrowingCallback();
		removeCallback();
		form.reset();
		await settle();
		expect(formListener).toBeCalledTimes(2);

		// An update throws once the reset is done. The updates after it still run.
		const removeThrowingUpdate = observer.onFormReset(() => () => {
			throw error;
		});
		ctx.onTestFinished(observer.onFormReset(() => update));
		form.reset();
		await settle();
		expect(update).toBeCalledTimes(2);
		expect(formListener).toBeCalledTimes(3);
		removeThrowingUpdate();
	});

	it('holds back form mutation notifications while a reset is pending', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		const cancelReset = (event: Event) => event.preventDefault();
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));
		ctx.onTestFinished(() => {
			form.removeEventListener('reset', cancelReset);
			observer.dispose();
			form.remove();
		});

		// The mutation is reported once the reset is done
		form.reset();
		const first = document.createElement('input');
		form.append(first);
		await Promise.resolve();
		expect(fieldListener).toBeCalledWith({ type: 'mutation', target: first });
		expect(formListener).not.toBeCalled();
		await settle();
		expect(formListener.mock.calls).toEqual([
			[{ type: 'mutation', target: form }],
			[{ type: 'reset', target: form }],
		]);

		// The mutation is still reported if the reset is canceled
		formListener.mockClear();
		form.addEventListener('reset', cancelReset, { once: true });
		form.reset();
		form.append(document.createElement('input'));
		await settle();
		expect(formListener.mock.calls).toEqual([
			[{ type: 'mutation', target: form }],
		]);

		// Listeners that throw don't keep the others from being notified, and
		// the first error still surfaces
		const mutationError = new Error('mutation listener failed');
		const resetError = new Error('reset listener failed');
		const errors = recordErrors(ctx, mutationError, resetError);
		const laterListener = vi.fn();
		ctx.onTestFinished(
			observer.onFormUpdate((event) => {
				throw event.type === 'mutation' ? mutationError : resetError;
			}),
		);
		ctx.onTestFinished(observer.onFormUpdate(laterListener));
		formListener.mockClear();
		fieldListener.mockClear();
		form.reset();
		form.append(document.createElement('input'));
		await settle();
		expect(laterListener.mock.calls).toEqual([
			[{ type: 'mutation', target: form }],
			[{ type: 'reset', target: form }],
		]);
		expect(formListener).toBeCalledWith({ type: 'reset', target: form });
		expect(fieldListener).toBeCalledWith({ type: 'reset', target: first });
		expect(errors).toEqual([mutationError]);
	});

	it('skips the update of a reset callback removed before the reset is done', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		document.body.append(form);

		const formListener = vi.fn();
		const update = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		const removeCallback = observer.onFormReset(() => update);
		form.reset();
		removeCallback();
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(update).not.toBeCalled();
		expect(formListener).toBeCalledTimes(1);
	});

	it('skips reset updates when the reset is canceled', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		document.body.append(form);

		const update = vi.fn();
		const prepare = vi.fn(() => update);
		const cancelReset = (event: Event) => event.preventDefault();
		form.addEventListener('reset', cancelReset);
		ctx.onTestFinished(observer.onFormReset(prepare));
		ctx.onTestFinished(() => {
			observer.dispose();
			form.remove();
		});

		form.reset();
		// Let the observer's next-tick reset callback run first
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(prepare).toBeCalledTimes(1);
		expect(update).not.toBeCalled();
	});

	it('listens to submit event', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const textarea = document.createElement('textarea');
		const submitButton = document.createElement('button');
		const submitHandler = (event: SubmitEvent) => event.preventDefault();
		form.append(input, textarea, submitButton);
		form.addEventListener('submit', submitHandler);
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));
		ctx.onTestFinished(() => form.removeEventListener('submit', submitHandler));

		await userEvent.click(submitButton);
		expect(formListener).toBeCalledWith({
			type: 'submit',
			target: form,
			submitter: submitButton,
		});
		expect(fieldListener).not.toBeCalled();
	});

	it('observe when the data-conform attribtute of the inputs change', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const textarea = document.createElement('textarea');

		form.append(input, textarea);
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));

		form.dataset.conform = 'test';

		await vi.waitFor(() => {
			expect(formListener).not.toBeCalled();
			expect(fieldListener).not.toBeCalled();
		});

		input.dataset.conform = 'foo';

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: form,
			});
			expect(fieldListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: input,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: textarea,
			});
		});

		expect(formListener).toBeCalledTimes(1);
		expect(fieldListener).toBeCalledTimes(1);

		input.dataset.conform = 'bar';

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenNthCalledWith(2, {
				type: 'mutation',
				target: form,
			});
			expect(fieldListener).toHaveBeenNthCalledWith(2, {
				type: 'mutation',
				target: input,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: textarea,
			});
		});

		expect(formListener).toBeCalledTimes(2);
		expect(fieldListener).toBeCalledTimes(2);
	});

	it('observe when the name attribtute of the inputs change', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const textarea = document.createElement('textarea');

		form.append(input, textarea);
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));

		await vi.waitFor(() => {
			expect(formListener).not.toBeCalled();
			expect(fieldListener).not.toBeCalled();
		});

		textarea.name = 'foo';

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: form,
			});
			expect(fieldListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: textarea,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: input,
			});
		});

		expect(formListener).toBeCalledTimes(1);
		expect(fieldListener).toBeCalledTimes(1);

		textarea.name = 'bar';

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenNthCalledWith(2, {
				type: 'mutation',
				target: form,
			});
			expect(fieldListener).toHaveBeenNthCalledWith(2, {
				type: 'mutation',
				target: textarea,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: input,
			});
		});

		expect(formListener).toBeCalledTimes(2);
		expect(fieldListener).toBeCalledTimes(2);
	});

	it('observe when the form attribtute of the inputs change', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const dummyForm = document.createElement('form');
		const input = document.createElement('input');
		const select = document.createElement('select');
		const option = document.createElement('option');

		option.value = 'foobar';
		select.append(option);

		dummyForm.id = 'dummy';
		form.append(input, select);
		document.body.append(form, dummyForm);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));

		await vi.waitFor(() => {
			expect(formListener).not.toBeCalled();
			expect(fieldListener).not.toBeCalled();
		});

		select.setAttribute('form', 'dummy');

		await vi.waitFor(() => {
			expect(formListener).toBeCalledWith({
				type: 'mutation',
				target: form,
			});
			expect(formListener).toBeCalledWith({
				type: 'mutation',
				target: dummyForm,
			});
			expect(fieldListener).toBeCalledWith({
				type: 'mutation',
				target: select,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: input,
			});
		});

		expect(formListener).toBeCalledTimes(2);
		expect(fieldListener).toBeCalledTimes(1);

		select.removeAttribute('form');

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenNthCalledWith(3, {
				type: 'mutation',
				target: form,
			});
			expect(formListener).toHaveBeenNthCalledWith(4, {
				type: 'mutation',
				target: dummyForm,
			});
			expect(fieldListener).toHaveBeenNthCalledWith(2, {
				type: 'mutation',
				target: select,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: input,
			});
		});

		expect(formListener).toBeCalledTimes(4);
		expect(fieldListener).toBeCalledTimes(2);
	});

	it('observe when the inputs are added or removed from the DOM', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const input = document.createElement('input');
		const textarea = document.createElement('textarea');

		form.append(input, textarea);
		document.body.append(form);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));

		expect(formListener).not.toBeCalled();
		expect(fieldListener).not.toBeCalled();

		form.removeChild(input);

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: form,
			});
			expect(fieldListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: input,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: textarea,
			});
		});

		expect(formListener).toBeCalledTimes(1);
		expect(fieldListener).toBeCalledTimes(1);

		form.appendChild(input);

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenNthCalledWith(2, {
				type: 'mutation',
				target: form,
			});
			expect(fieldListener).toHaveBeenNthCalledWith(2, {
				type: 'mutation',
				target: input,
			});
			expect(fieldListener).not.toBeCalledWith({
				type: 'mutation',
				target: textarea,
			});
		});

		expect(formListener).toBeCalledTimes(2);
		expect(fieldListener).toBeCalledTimes(2);
	});

	it('observe when the forms are added or removed from the DOM', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');
		const emptyForm = document.createElement('form');
		const input = document.createElement('input');
		const textarea = document.createElement('textarea');

		form.append(input, textarea);
		document.body.append(form, emptyForm);

		const formListener = vi.fn();
		const fieldListener = vi.fn();
		ctx.onTestFinished(observer.onFormUpdate(formListener));
		ctx.onTestFinished(observer.onFieldUpdate(fieldListener));

		expect(formListener).not.toBeCalled();
		expect(fieldListener).not.toBeCalled();

		emptyForm.remove();

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: emptyForm,
			});
			expect(fieldListener).not.toBeCalled();
		});

		expect(formListener).toBeCalledTimes(1);
		expect(fieldListener).toBeCalledTimes(0);

		form.remove();

		await vi.waitFor(() => {
			expect(formListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: form,
			});
			expect(fieldListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: input,
			});
			expect(fieldListener).toHaveBeenCalledWith({
				type: 'mutation',
				target: textarea,
			});
		});

		expect(formListener).toBeCalledTimes(2);
		expect(fieldListener).toBeCalledTimes(2);
	});

	it('listens to internal update event', async (ctx) => {
		const observer = createGlobalFormsObserver();
		const form = document.createElement('form');

		document.body.append(form);

		const internalListener = vi.fn();
		const unsubscribe = observer.onInternalUpdate(internalListener);

		ctx.onTestFinished(() => unsubscribe());

		dispatchInternalUpdateEvent(form);

		await vi.waitFor(() => {
			expect(internalListener).toHaveBeenCalledWith({
				target: form,
			});
		});
	});
});

describe('change', () => {
	it('dispatch input and change events', async (ctx) => {
		const input = document.createElement('input');
		const handler = vi.fn();
		const handleEvent = (event: Event) => {
			if (event.target !== input) {
				expect.fail('Event target is not the input element');
			}
			handler(event.type, input.value, event.bubbles);
		};

		input.addEventListener('change', handleEvent);
		input.addEventListener('input', handleEvent);
		ctx.onTestFinished(() => input.removeEventListener('change', handleEvent));
		ctx.onTestFinished(() => input.removeEventListener('input', handleEvent));

		change(input, 'example');

		expect(handler).toHaveBeenNthCalledWith(1, 'input', 'example', true);
		expect(handler).toHaveBeenNthCalledWith(2, 'change', 'example', true);
		expect(input.value).toBe('example');
	});

	it('dispatches events when forceDispatch is enabled', (ctx) => {
		const input = document.createElement('input');
		const handleChange = vi.fn();
		const handleInput = vi.fn();

		input.addEventListener('change', handleChange);
		input.addEventListener('input', handleInput);
		ctx.onTestFinished(() => input.removeEventListener('change', handleChange));
		ctx.onTestFinished(() => input.removeEventListener('input', handleInput));

		input.value = 'example';

		const changed = change(input, 'example', { forceDispatch: true });

		expect(changed).toBe(false);
		expect(input.value).toBe('example');
		expect(handleInput).toBeCalled();
		expect(handleChange).toBeCalled();
	});

	it('dispatches fieldset events when forceDispatch is enabled', (ctx) => {
		const fieldset = document.createElement('fieldset');
		fieldset.name = 'members';

		const memberId = document.createElement('input');
		memberId.name = 'members[0].id';
		memberId.value = '1';

		fieldset.append(memberId);

		const handler = vi.fn();
		const handleEvent = (event: Event) => {
			if (event.target === fieldset) {
				handler(event.type, event.bubbles);
			}
		};

		fieldset.addEventListener('input', handleEvent);
		fieldset.addEventListener('change', handleEvent);
		ctx.onTestFinished(() =>
			fieldset.removeEventListener('input', handleEvent),
		);
		ctx.onTestFinished(() =>
			fieldset.removeEventListener('change', handleEvent),
		);

		const changed = change(
			fieldset,
			[
				{
					id: '1',
				},
			],
			{ forceDispatch: true },
		);

		expect(changed).toBe(false);
		expect(handler).toHaveBeenNthCalledWith(1, 'input', true);
		expect(handler).toHaveBeenNthCalledWith(2, 'change', true);
	});

	it('dispatches group events when clearing a fieldset radio selection', (ctx) => {
		const form = document.createElement('form');
		const fieldset = document.createElement('fieldset');
		fieldset.name = 'choice';

		const radioA = document.createElement('input');
		radioA.type = 'radio';
		radioA.name = 'choice';
		radioA.value = 'a';

		const radioB = document.createElement('input');
		radioB.type = 'radio';
		radioB.name = 'choice';
		radioB.value = 'b';
		radioB.checked = true;

		fieldset.append(radioA, radioB);
		form.append(fieldset);

		const handler = vi.fn();
		const handleEvent = (event: Event) => {
			if (event.target === fieldset) {
				handler(event.type, event.bubbles);
			}
		};

		fieldset.addEventListener('input', handleEvent);
		fieldset.addEventListener('change', handleEvent);
		ctx.onTestFinished(() =>
			fieldset.removeEventListener('input', handleEvent),
		);
		ctx.onTestFinished(() =>
			fieldset.removeEventListener('change', handleEvent),
		);

		const changed = change(fieldset, null);

		expect(changed).toBe(true);
		expect(radioA.checked).toBe(false);
		expect(radioB.checked).toBe(false);
		expect(handler).toHaveBeenNthCalledWith(1, 'input', true);
		expect(handler).toHaveBeenNthCalledWith(2, 'change', true);
	});

	it('updates checkbox input collections in one call', (ctx) => {
		const checkboxA = document.createElement('input');
		checkboxA.type = 'checkbox';
		checkboxA.name = 'topics';
		checkboxA.value = 'a';
		checkboxA.checked = true;

		const checkboxB = document.createElement('input');
		checkboxB.type = 'checkbox';
		checkboxB.name = 'topics';
		checkboxB.value = 'b';
		checkboxB.checked = true;

		const handler = vi.fn();
		const handleEvent = (event: Event) => {
			if (event.target instanceof HTMLInputElement) {
				handler(event.type, event.target.value);
			}
		};

		checkboxA.addEventListener('input', handleEvent);
		checkboxA.addEventListener('change', handleEvent);
		checkboxB.addEventListener('input', handleEvent);
		checkboxB.addEventListener('change', handleEvent);
		ctx.onTestFinished(() =>
			checkboxA.removeEventListener('input', handleEvent),
		);
		ctx.onTestFinished(() =>
			checkboxA.removeEventListener('change', handleEvent),
		);
		ctx.onTestFinished(() =>
			checkboxB.removeEventListener('input', handleEvent),
		);
		ctx.onTestFinished(() =>
			checkboxB.removeEventListener('change', handleEvent),
		);

		const inputs = [checkboxA, checkboxB] as Array<HTMLInputElement>;
		const changed = change(inputs, []);

		expect(changed).toBe(true);
		expect(checkboxA.checked).toBe(false);
		expect(checkboxB.checked).toBe(false);
		expect(handler).toHaveBeenCalledWith('input', 'a');
		expect(handler).toHaveBeenCalledWith('change', 'a');
		expect(handler).toHaveBeenCalledWith('input', 'b');
		expect(handler).toHaveBeenCalledWith('change', 'b');
	});
});

describe('focus', () => {
	it('dispatch focus and focusin events', async (ctx) => {
		const input = document.createElement('input');
		const handler = vi.fn();
		const handleEvent = (event: Event) => {
			if (event.target !== input) {
				expect.fail('Event target is not the input element');
			}
			handler(event.type, event.bubbles);
		};

		input.addEventListener('focus', handleEvent);
		input.addEventListener('focusin', handleEvent);
		ctx.onTestFinished(() => input.removeEventListener('focus', handleEvent));
		ctx.onTestFinished(() => input.removeEventListener('focusin', handleEvent));

		focus(input);

		expect(handler).toHaveBeenNthCalledWith(1, 'focusin', true);
		expect(handler).toHaveBeenNthCalledWith(2, 'focus', false);
	});
});

describe('blur', () => {
	it('dispatch focus and focusin events', async (ctx) => {
		const input = document.createElement('input');
		const handler = vi.fn();
		const handleEvent = (event: Event) => {
			if (event.target !== input) {
				expect.fail('Event target is not the input element');
			}
			handler(event.type, event.bubbles);
		};

		input.addEventListener('focusout', handleEvent);
		input.addEventListener('blur', handleEvent);
		ctx.onTestFinished(() =>
			input.removeEventListener('focusout', handleEvent),
		);
		ctx.onTestFinished(() => input.removeEventListener('blur', handleEvent));

		blur(input);

		expect(handler).toHaveBeenNthCalledWith(1, 'focusout', true);
		expect(handler).toHaveBeenNthCalledWith(2, 'blur', false);
	});
});

describe('requestSubmit', () => {
	it('dispatches a submit event with the provided submitter', (ctx) => {
		const form = document.createElement('form');
		const submitter = document.createElement('button');
		const handleSubmit = vi.fn();
		const submitEventListener = (event: SubmitEvent) => {
			event.preventDefault();
			handleSubmit(event.target, event.submitter);
		};

		form.appendChild(submitter);
		document.body.appendChild(form);

		form.addEventListener('submit', submitEventListener);
		ctx.onTestFinished(() => {
			form.removeEventListener('submit', submitEventListener);
			document.body.removeChild(form);
		});

		requestSubmit(form, submitter);

		expect(handleSubmit).toBeCalledTimes(1);
		expect(handleSubmit).toBeCalledWith(form, submitter);
	});

	it('clicks the provided connected submitter when requestSubmit is unavailable', (ctx) => {
		const form = document.createElement('form');
		const submitter = document.createElement('button');
		const handleSubmit = vi.fn();
		const submitEventListener = (event: SubmitEvent) => {
			event.preventDefault();
			handleSubmit(event.target, event.submitter);
		};

		form.addEventListener('submit', submitEventListener);
		form.appendChild(submitter);
		document.body.appendChild(form);
		Object.defineProperty(form, 'requestSubmit', {
			value: undefined,
			configurable: true,
		});

		ctx.onTestFinished(() => {
			form.removeEventListener('submit', submitEventListener);
			document.body.removeChild(form);
		});

		requestSubmit(form, submitter);

		expect(handleSubmit).toBeCalledTimes(1);
		expect(handleSubmit).toBeCalledWith(form, submitter);
	});

	it('throws when submitter is not associated with the form', () => {
		const form = document.createElement('form');
		const submitter = document.createElement('button');

		expect(() => requestSubmit(form, submitter)).toThrow(
			'Submitter must be associated with the form.',
		);
	});

	it('creates a temporary submitter when requestSubmit is unavailable and submitter is null', (ctx) => {
		const form = document.createElement('form');
		const handleSubmit = vi.fn();
		const submitEventListener = (event: SubmitEvent) => {
			event.preventDefault();
			handleSubmit(event.target, event.submitter);
		};

		document.body.appendChild(form);
		Object.defineProperty(form, 'requestSubmit', {
			value: undefined,
			configurable: true,
		});

		form.addEventListener('submit', submitEventListener);
		ctx.onTestFinished(() =>
			form.removeEventListener('submit', submitEventListener),
		);
		ctx.onTestFinished(() => {
			document.body.removeChild(form);
		});

		requestSubmit(form, null);

		expect(handleSubmit).toBeCalledTimes(1);
		expect(handleSubmit).toBeCalledWith(form, expect.any(HTMLButtonElement));

		for (const [, submitter] of handleSubmit.mock.calls) {
			expect(submitter.hidden).toBe(true);
			expect(submitter.isConnected).toBe(false);
		}
	});

	it('throws when form is missing', () => {
		expect(() => requestSubmit(null, null)).toThrow(
			'Form element is required to trigger submission.',
		);
	});

	it('throws when submitter is not a button or input element', () => {
		const form = document.createElement('form');
		const submitter = document.createElement('div');

		expect(() => requestSubmit(form, submitter)).toThrow(
			'Submitter must be a button or input element or null.',
		);
	});
});

describe('requestIntent', () => {
	it('supports a form containing a field named id', (ctx) => {
		const form = document.createElement('form');
		const input = document.createElement('input');
		const handleSubmit = vi.fn();
		const submitEventListener = (event: SubmitEvent) => {
			event.preventDefault();
			const submitter = event.submitter as HTMLButtonElement;

			handleSubmit(submitter.parentElement, submitter.form);
		};

		form.id = 'test-form';
		input.name = 'id';
		form.appendChild(input);
		form.addEventListener('submit', submitEventListener);
		document.body.appendChild(form);
		ctx.onTestFinished(() => {
			form.removeEventListener('submit', submitEventListener);
			form.remove();
		});

		requestIntent(form, 'intent', 'clobbered');

		expect(handleSubmit).toHaveBeenCalledWith(document.body, form);
	});

	it('mounts the submitter inside a form without an ID', (ctx) => {
		const form = document.createElement('form');
		const handleSubmit = vi.fn();
		const submitEventListener = (event: SubmitEvent) => {
			event.preventDefault();
			const submitter = event.submitter as HTMLButtonElement;

			handleSubmit(submitter.parentElement, submitter.form);
		};

		form.addEventListener('submit', submitEventListener);
		document.body.appendChild(form);
		ctx.onTestFinished(() => {
			form.removeEventListener('submit', submitEventListener);
			form.remove();
		});

		requestIntent(form, 'intent', 'fallback');

		expect(handleSubmit).toHaveBeenCalledWith(form, form);
		expect(form.elements).toHaveLength(0);
	});
});

test('isGlobalInstance', () => {
	class CustomFile {
		name: string;
		contents: string[];
		constructor(contents: string[], name: string) {
			this.name = name;
			this.contents = contents;
		}
	}

	const file = new File(['hello', 'world'], 'example.txt');
	const fileList = createFileList([file]);
	const customFile = new CustomFile(['hello', 'world'], 'example.txt');

	expect(isGlobalInstance(null, 'File')).toBe(false);
	expect(isGlobalInstance(file, 'File')).toBe(true);
	vi.stubGlobal('File', null);
	expect(isGlobalInstance(file, 'File')).toBe(false);
	vi.stubGlobal('File', CustomFile);
	expect(isGlobalInstance(file, 'File')).toBe(false);
	expect(isGlobalInstance(customFile, 'File')).toBe(true);

	expect(isGlobalInstance(null, 'FileList')).toBe(false);
	expect(isGlobalInstance(fileList, 'FileList')).toBe(true);
	vi.stubGlobal('FileList', null);
	expect(isGlobalInstance(fileList, 'FileList')).toBe(false);
	vi.stubGlobal('FileList', CustomFile);
	expect(isGlobalInstance(fileList, 'FileList')).toBe(false);
	expect(isGlobalInstance(customFile, 'FileList')).toBe(true);
});

test('isFieldElement', () => {
	function createInput(type?: string) {
		const element = document.createElement('input');

		if (type) {
			element.type = type;
		}

		return element;
	}

	expect(isFieldElement(null)).toBe(false);
	expect(isFieldElement(createInput())).toBe(true);
	expect(isFieldElement(createInput('button'))).toBe(false);
});
