/// <reference types="@vitest/browser/matchers" />
import { describe, it, expect, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { Locator, userEvent } from 'vitest/browser';
import { BaseControl, useControl, useForm, useFormData } from '../future';
import { createFileList } from '@conform-to/dom';
import type { FormValue, SubmissionResult } from '@conform-to/dom/future';
import { parseSubmission, report } from '@conform-to/dom/future';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

describe('future export: useControl', () => {
	function Form(props: { id?: string; children: React.ReactNode }) {
		return (
			<form id={props.id} onSubmit={(event) => event.preventDefault()}>
				{props.children}
				<button type="submit">Submit</button>
				<button type="reset">Reset</button>
			</form>
		);
	}

	function Input(props: {
		name?: string;
		type?: string;
		defaultValue?: string | string[];
		defaultChecked?: boolean;
		value?: string;
		label?: string;
		onRender?: (formElement: HTMLFormElement | null) => void;
		onChange?: (value: string | string[], checked?: boolean) => void;
		onBlur?: () => void;
		onFocus?: () => void;
		options?: string[];
		multiple?: boolean;
	}) {
		const name = `${props.name}-base`;
		const baseId = `${props.name}-base-${props.value}`;
		const controlName = `${props.name}-control`;
		const controlId = `${props.name}-control-${props.value}`;
		// @ts-expect-error - We know what we're doing with the control type here
		const control = useControl({
			defaultValue: props.defaultValue,
			defaultChecked: props.defaultChecked,
			value: props.value,
		});
		const onRender = props.onRender;

		useEffect(() => {
			if (onRender) {
				onRender(control.formRef.current);
			}
		}, [onRender, control.formRef]);

		return (
			<div>
				<label htmlFor={baseId}>
					{props.label ? `${props.label} (base)` : 'Base'}
				</label>
				{props.type === 'textarea' ? (
					<textarea
						id={baseId}
						name={name}
						ref={control.register}
						defaultValue={props.defaultValue}
						onChange={(event) => props.onChange?.(event.target.value)}
						onBlur={props.onBlur}
						onFocus={props.onFocus}
					/>
				) : props.type === 'select' ? (
					<select
						id={baseId}
						name={name}
						ref={control.register}
						defaultValue={props.defaultValue}
						onChange={(event) => {
							if (event.target instanceof HTMLSelectElement) {
								props.onChange?.(
									props.multiple
										? Array.from(event.target.selectedOptions).map(
												(option) => option.value,
											)
										: event.target.value,
								);
							}
						}}
						onBlur={props.onBlur}
						onFocus={props.onFocus}
						multiple={props.multiple}
					>
						<option value="">Select an option</option>
					</select>
				) : (
					<input
						id={baseId}
						type={props.type}
						name={name}
						ref={control.register}
						defaultValue={props.defaultValue}
						defaultChecked={props.defaultChecked}
						value={props.value}
						onChange={(event) => {
							if (props.type === 'checkbox' || props.type === 'radio') {
								props.onChange?.(event.target.value, event.target.checked);
							} else if (props.type === 'file') {
								props.onChange?.(
									// We will only validate the file name as vitest wasn't able to assert the file objects in the input properly
									// e.g. await expect.poll(() => getFiles(baseInput)).toEqual([new File()]); will pass as long as the file input is not empty
									Array.from(event.target.files ?? []).map((file) => file.name),
								);
							} else {
								props.onChange?.(event.target.value);
							}
						}}
						onBlur={props.onBlur}
						onFocus={props.onFocus}
						multiple={props.multiple}
					/>
				)}
				<label htmlFor={controlId}>
					{props.label ? `${props.label} (control)` : 'Control'}
				</label>
				{props.type === 'checkbox' || props.type === 'radio' ? (
					<input
						id={controlId}
						name={controlName}
						type={props.type}
						value={props.value}
						checked={control.checked ?? false}
						onChange={(event) => control.change(event.target.checked)}
						onBlur={control.blur}
						onFocus={control.focus}
					/>
				) : props.type === 'textarea' ? (
					<textarea
						id={controlId}
						value={control.value ?? props.defaultValue}
						onChange={(event) => control.change(event.target.value)}
						onBlur={control.blur}
						onFocus={control.focus}
					/>
				) : props.type === 'select' ? (
					<select
						id={controlId}
						value={
							props.multiple ? (control.options ?? []) : (control.value ?? '')
						}
						onChange={(event) =>
							control.change(
								props.multiple
									? Array.from(event.target.selectedOptions).map(
											(option) => option.value,
										)
									: event.target.value,
							)
						}
						onBlur={control.blur}
						onFocus={control.focus}
						multiple={props.multiple}
					>
						<option value="">Select an option</option>
						{props.options?.map((option) => (
							<option key={option} value={option}>
								{option}
							</option>
						))}
					</select>
				) : (
					<input
						id={controlId}
						type={props.type}
						value={control.value ?? props.defaultValue}
						onChange={(event) =>
							control.change(
								props.type === 'file'
									? Array.from(event.target.files ?? [])
									: event.target.value,
							)
						}
						ref={(element) => {
							if (element && element.type === 'file') {
								element.files = createFileList(control.files ?? []);
							}
						}}
						onBlur={control.blur}
						onFocus={control.focus}
						multiple={props.multiple}
					/>
				)}
			</div>
		);
	}

	function CustomControl<Payload>(props: {
		label?: string;
		name: string;
		type?: 'fieldset' | undefined;
		defaultValue: unknown;
		parse: (payload: unknown) => Payload;
		serialize?: (value: Payload) => FormValue;
		changeButtonValue?: Payload;
	}) {
		const control = useControl({
			defaultValue: props.defaultValue,
			parse: props.parse,
			serialize: props.serialize,
		});

		return (
			<>
				{props.type === 'fieldset' ? (
					<BaseControl
						type={props.type}
						name={props.name}
						ref={control.register}
						defaultValue={control.defaultValue}
					/>
				) : (
					<BaseControl
						name={props.name}
						ref={control.register}
						defaultValue={`${control.defaultValue ?? ''}`}
					/>
				)}
				<button
					type="button"
					onClick={() => control.change(props.changeButtonValue ?? null)}
					onFocus={() => control.focus()}
					onBlur={() => control.blur()}
				>
					Change
				</button>
				<button
					type="button"
					onClick={() => control.change(null)}
					onFocus={() => control.focus()}
					onBlur={() => control.blur()}
				>
					Clear
				</button>
				<output aria-label={props.label}>
					{JSON.stringify(control.payload)}
				</output>
			</>
		);
	}

	function getElement<C>(locator: Locator, ctor: new () => C): C {
		const element = locator.query();

		if (element instanceof ctor) {
			return element;
		}

		expect.fail(`Element should be an instance of ${ctor.name}`);
	}

	function getFiles(locator: Locator): File[] {
		const element = locator.query();

		if (element instanceof HTMLInputElement && element.type === 'file') {
			return Array.from(element.files ?? []);
		}

		throw new Error('Element not found');
	}

	function formatOutput(value: unknown): string {
		if (typeof value === 'undefined') {
			return 'undefined';
		}

		return JSON.stringify(value);
	}

	it('supports emulating focus and blur events', async () => {
		const focusHandler = vi.fn();
		const blurHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input
					type="text"
					defaultValue=""
					onFocus={focusHandler}
					onBlur={blurHandler}
				/>
			</Form>,
		);

		const controlInput = screen.getByLabelText('Control');

		expect(focusHandler).toBeCalledTimes(0);
		expect(blurHandler).toBeCalledTimes(0);

		await userEvent.click(controlInput);
		expect(focusHandler).toBeCalledTimes(1);
		expect(blurHandler).toBeCalledTimes(0);

		await userEvent.click(document.body);
		expect(focusHandler).toBeCalledTimes(1);
		expect(blurHandler).toBeCalledTimes(1);
	});

	it('supports emulating a text input', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input type="text" defaultValue="" onChange={changeHandler} />
			</Form>,
		);

		const baseInput = screen.getByLabelText('Base');
		const controlInput = screen.getByLabelText('Control');
		const resetButton = screen.getByText('Reset');

		await expect.element(controlInput).toHaveValue('');

		await userEvent.type(controlInput, 'foo');

		expect(changeHandler).toHaveBeenNthCalledWith(1, 'f');
		expect(changeHandler).toHaveBeenNthCalledWith(2, 'fo');
		expect(changeHandler).toHaveBeenNthCalledWith(3, 'foo');

		await expect.element(baseInput).toHaveValue('foo');
		await expect.element(controlInput).toHaveValue('foo');

		await userEvent.click(resetButton);
		await expect.element(baseInput).toHaveValue('');
		await expect.element(controlInput).toHaveValue('');

		await userEvent.type(baseInput, 'bar');
		expect(changeHandler).toHaveBeenNthCalledWith(4, 'b');
		expect(changeHandler).toHaveBeenNthCalledWith(5, 'ba');
		expect(changeHandler).toHaveBeenNthCalledWith(6, 'bar');

		await expect.element(baseInput).toHaveValue('bar');
		await expect.element(controlInput).toHaveValue('bar');

		const input = getElement(baseInput, HTMLInputElement);

		input.value = 'hello world';
		await expect.element(baseInput).toHaveValue('hello world');
		await expect.element(controlInput).not.toHaveValue('hello world');

		input.dataset.conform = 'test';
		await expect.element(baseInput).toHaveValue('hello world');
		await expect.element(controlInput).toHaveValue('hello world');
	});

	it('supports emulating a checkbox', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input
					type="checkbox"
					defaultChecked={false}
					value="on"
					onChange={changeHandler}
				/>
			</Form>,
		);

		const baseInput = screen.getByLabelText('Base');
		const controlInput = screen.getByLabelText('Control');
		const resetButton = screen.getByText('Reset');

		await userEvent.click(controlInput);
		await expect.element(baseInput).toBeChecked();
		expect(changeHandler).toHaveBeenNthCalledWith(1, 'on', true);

		await userEvent.click(controlInput);
		await expect.element(baseInput).not.toBeChecked();
		expect(changeHandler).toHaveBeenNthCalledWith(2, 'on', false);

		const input = getElement(baseInput, HTMLInputElement);

		input.checked = true;
		await expect.element(controlInput).not.toBeChecked();

		input.dataset.conform = 'test';
		await expect.element(controlInput).toBeChecked();

		await userEvent.click(resetButton);
		await expect.element(controlInput).not.toBeChecked();
	});

	it('treats unchecked checkboxes as cleared payloads', async () => {
		function CheckboxAccessorProbe() {
			const control = useControl({
				value: 'yes',
			});

			return (
				<>
					<input
						type="checkbox"
						name="newsletter"
						value="yes"
						ref={control.register}
					/>
					<output aria-label="checkbox payload">
						{formatOutput(control.payload)}
					</output>
					<output aria-label="checkbox checked">
						{formatOutput(control.checked)}
					</output>
				</>
			);
		}

		const screen = await render(
			<Form>
				<CheckboxAccessorProbe />
			</Form>,
		);

		await expect
			.element(screen.getByLabelText('checkbox payload'))
			.toHaveTextContent('null');
		await expect
			.element(screen.getByLabelText('checkbox checked'))
			.toHaveTextContent('false');
	});

	it('supports emulating a radio button', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input
					type="radio"
					name="flag"
					value="yes"
					label="Yes"
					onChange={changeHandler}
				/>
				<Input
					type="radio"
					name="flag"
					value="no"
					label="No"
					onChange={changeHandler}
				/>
			</Form>,
		);

		const yesBaseInput = screen.getByLabelText('Yes (base)');
		const noBaseInput = screen.getByLabelText('No (base)');
		const yesControlInput = screen.getByLabelText('Yes (control)');
		const noControlInput = screen.getByLabelText('No (control)');
		const resetButton = screen.getByText('Reset');

		await expect.element(yesControlInput).not.toBeChecked();
		await expect.element(noControlInput).not.toBeChecked();

		await userEvent.click(yesControlInput);
		await expect.element(yesControlInput).toBeChecked();
		await expect.element(noControlInput).not.toBeChecked();

		expect(changeHandler).toHaveBeenNthCalledWith(1, 'yes', true);

		await userEvent.click(noBaseInput);
		await expect.element(yesControlInput).not.toBeChecked();
		await expect.element(noControlInput).toBeChecked();

		await userEvent.click(resetButton);

		await expect.element(yesControlInput).not.toBeChecked();
		await expect.element(noControlInput).not.toBeChecked();

		const yesInputElement = getElement(yesBaseInput, HTMLInputElement);

		yesInputElement.checked = true;
		await expect.element(yesBaseInput).toBeChecked();
		await expect.element(noBaseInput).not.toBeChecked();
		await expect.element(yesControlInput).not.toBeChecked();
		await expect.element(noControlInput).not.toBeChecked();

		yesInputElement.dataset.conform = 'test';
		await expect.element(yesBaseInput).toBeChecked();
		await expect.element(noBaseInput).not.toBeChecked();
		await expect.element(yesControlInput).toBeChecked();
		await expect.element(noControlInput).not.toBeChecked();
	});

	it('updates payload for checkbox and radio groups', async () => {
		function InputGroup(props: {
			type: 'checkbox' | 'radio';
			name: string;
			label: string;
		}) {
			const control = useControl();

			return (
				<div
					ref={(wrapper) =>
						control.register(wrapper?.querySelectorAll('input'))
					}
				>
					<label>
						<input type={props.type} name={props.name} value="a" /> A
					</label>
					<label>
						<input type={props.type} name={props.name} value="b" /> B
					</label>
					<output aria-label={props.label}>
						{JSON.stringify(control.payload)}
					</output>
					{props.type === 'checkbox' ? (
						<button type="button" onClick={() => control.change(null)}>
							Clear {props.label}
						</button>
					) : null}
				</div>
			);
		}

		const screen = await render(
			<Form>
				<InputGroup type="checkbox" name="interests" label="checkbox payload" />
				<InputGroup type="radio" name="choice" label="radio payload" />
			</Form>,
		);

		await userEvent.click(screen.getByRole('checkbox', { name: 'A' }));

		await expect
			.element(screen.getByLabelText('checkbox payload'))
			.toHaveTextContent(JSON.stringify(['a']));

		await userEvent.click(screen.getByRole('checkbox', { name: 'B' }));

		await expect
			.element(screen.getByLabelText('checkbox payload'))
			.toHaveTextContent(JSON.stringify(['a', 'b']));

		await userEvent.click(
			screen.getByRole('button', { name: 'Clear checkbox payload' }),
		);

		await expect
			.element(screen.getByLabelText('checkbox payload'))
			.toHaveTextContent(JSON.stringify([]));

		await userEvent.click(screen.getByRole('radio', { name: 'B' }));

		await expect
			.element(screen.getByLabelText('radio payload'))
			.toHaveTextContent(JSON.stringify('b'));
	});

	it('supports emulating a select', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input
					type="select"
					defaultValue=""
					onChange={changeHandler}
					options={['foo', 'bar']}
				/>
			</Form>,
		);

		const baseInput = screen.getByLabelText('Base');
		const controlInput = screen.getByLabelText('Control');
		const resetButton = screen.getByText('Reset');

		const controlElement = getElement(controlInput, HTMLSelectElement);

		await expect.element(controlInput).toHaveValue('');

		await userEvent.selectOptions(controlElement, 'foo');
		await expect.element(baseInput).toHaveValue('foo');
		await expect.element(controlInput).toHaveValue('foo');

		expect(changeHandler).toHaveBeenNthCalledWith(1, 'foo');

		await userEvent.click(resetButton);
		await expect.element(baseInput).toHaveValue('');
		await expect.element(controlInput).toHaveValue('');

		await userEvent.selectOptions(controlElement, 'bar');
		expect(changeHandler).toHaveBeenNthCalledWith(2, 'bar');

		await expect.element(baseInput).toHaveValue('bar');
		await expect.element(controlInput).toHaveValue('bar');

		const baseElement = getElement(baseInput, HTMLSelectElement);

		baseElement.selectedIndex = 1;
		await expect.element(baseInput).toHaveValue('foo');
		await expect.element(controlInput).toHaveValue('bar');

		baseElement.dataset.conform = 'test';
		await expect.element(baseInput).toHaveValue('foo');
		await expect.element(controlInput).toHaveValue('foo');
	});

	it('supports emulating a file input', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input type="file" onChange={changeHandler} />
			</Form>,
		);

		const baseInput = screen.getByLabelText('Base');
		const controlInput = screen.getByLabelText('Control');
		const resetButton = screen.getByText('Reset');
		const txtFile = new File(['hello world'], 'example.txt', {
			type: 'text/plain',
		});
		const sqlFile = new File(['CREATE TABLE users;'], 'schema.sql', {
			type: 'application/sql',
		});

		await expect.poll(() => getFiles(controlInput)).toEqual([]);

		await userEvent.upload(controlInput, txtFile);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([txtFile.name]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([txtFile.name]);

		expect(changeHandler).toHaveBeenNthCalledWith(1, [txtFile.name]);

		await userEvent.click(resetButton);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([]);

		await userEvent.upload(baseInput, sqlFile);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([sqlFile.name]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([sqlFile.name]);

		expect(changeHandler).toHaveBeenNthCalledWith(2, [sqlFile.name]);

		const baseElement = getElement(baseInput, HTMLInputElement);

		baseElement.files = createFileList([]);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([sqlFile.name]);

		baseElement.dataset.conform = 'test';
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([]);
	});

	it('supports emulating a multiple file input', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input type="file" onChange={changeHandler} multiple />
			</Form>,
		);

		const baseInput = screen.getByLabelText('Base');
		const controlInput = screen.getByLabelText('Control');
		const resetButton = screen.getByText('Reset');
		const txtFile = new File(['hello world'], 'example.txt', {
			type: 'text/plain',
		});
		const sqlFile = new File(['CREATE TABLE users;'], 'schema.sql', {
			type: 'application/sql',
		});
		const csvFile = new File(['name,email'], 'users.csv', {
			type: 'text/csv',
		});

		await expect.poll(() => getFiles(controlInput)).toEqual([]);

		await userEvent.upload(controlInput, [txtFile, sqlFile]);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([txtFile.name, sqlFile.name]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([txtFile.name, sqlFile.name]);

		expect(changeHandler).toHaveBeenNthCalledWith(1, [
			txtFile.name,
			sqlFile.name,
		]);

		await userEvent.click(resetButton);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([]);

		const baseElement = getElement(baseInput, HTMLInputElement);

		baseElement.files = createFileList([csvFile, sqlFile]);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([csvFile.name, sqlFile.name]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([]);

		baseElement.dataset.conform = 'test';
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([csvFile.name, sqlFile.name]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([csvFile.name, sqlFile.name]);

		// Clearing the file input by uploading nothing
		await userEvent.upload(controlInput, []);
		await expect
			.poll(() => getFiles(baseInput).map((file) => file.name))
			.toEqual([]);
		await expect
			.poll(() => getFiles(controlInput).map((file) => file.name))
			.toEqual([]);
	});

	it('supports emulating a multiple select', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input
					type="select"
					defaultValue={[]}
					onChange={changeHandler}
					options={['foo', 'bar', 'baz']}
					multiple
				/>
			</Form>,
		);

		const baseInput = screen.getByLabelText('Base');
		const controlInput = screen.getByLabelText('Control');
		const resetButton = screen.getByText('Reset');

		const controlElement = getElement(controlInput, HTMLSelectElement);

		await expect.element(controlInput).toHaveValue([]);

		await userEvent.selectOptions(controlElement, 'foo');

		expect(changeHandler).toHaveBeenNthCalledWith(1, ['foo']);

		await expect.element(baseInput).toHaveValue(['foo']);
		await expect.element(controlInput).toHaveValue(['foo']);

		await userEvent.click(resetButton);
		await expect.element(baseInput).toHaveValue([]);
		await expect.element(controlInput).toHaveValue([]);

		await userEvent.selectOptions(controlElement, ['bar', 'baz']);
		expect(changeHandler).toHaveBeenNthCalledWith(2, ['bar', 'baz']);

		await expect.element(baseInput).toHaveValue(['bar', 'baz']);
		await expect.element(controlInput).toHaveValue(['bar', 'baz']);

		const baseElement = getElement(baseInput, HTMLSelectElement);

		for (const option of baseElement.options) {
			option.selected = ['foo', 'baz'].includes(option.value);
		}
		await expect.element(baseInput).toHaveValue(['foo', 'baz']);
		await expect.element(controlInput).toHaveValue(['bar', 'baz']);

		baseElement.dataset.conform = 'test';
		await expect.element(baseInput).toHaveValue(['foo', 'baz']);
		await expect.element(controlInput).toHaveValue(['foo', 'baz']);
	});

	it('treats cleared array payloads as both options and files views', async () => {
		function EmptyArrayAccessorProbe() {
			const control = useControl({
				defaultValue: ['foo'],
			});

			return (
				<>
					<select
						multiple
						name="tags"
						ref={control.register}
						defaultValue={['foo']}
					>
						<option value="foo">Foo</option>
						<option value="bar">Bar</option>
					</select>
					<button type="button" onClick={() => control.change([])}>
						Clear tags
					</button>
					<output aria-label="array payload">
						{formatOutput(control.payload)}
					</output>
					<output aria-label="array options">
						{formatOutput(control.options)}
					</output>
					<output aria-label="array files">
						{formatOutput(
							control.files?.map((file) => file.name) ?? control.files,
						)}
					</output>
				</>
			);
		}

		const screen = await render(
			<Form>
				<EmptyArrayAccessorProbe />
			</Form>,
		);

		await expect
			.element(screen.getByLabelText('array payload'))
			.toHaveTextContent('["foo"]');
		await expect
			.element(screen.getByLabelText('array options'))
			.toHaveTextContent('["foo"]');
		await expect
			.element(screen.getByLabelText('array files'))
			.toHaveTextContent('undefined');

		await userEvent.click(screen.getByRole('button', { name: 'Clear tags' }));

		await expect
			.element(screen.getByLabelText('array payload'))
			.toHaveTextContent('[]');
		await expect
			.element(screen.getByLabelText('array options'))
			.toHaveTextContent('[]');
		await expect
			.element(screen.getByLabelText('array files'))
			.toHaveTextContent('[]');
	});

	it('supports emulating a textarea', async () => {
		const changeHandler = vi.fn();
		const screen = await render(
			<Form>
				<Input type="textarea" onChange={changeHandler} defaultValue="" />
			</Form>,
		);

		const baseInput = screen.getByLabelText('Base');
		const controlInput = screen.getByLabelText('Control');
		const resetButton = screen.getByText('Reset');

		await expect.element(controlInput).toHaveValue('');

		await userEvent.type(controlInput, 'foo');

		expect(changeHandler).toHaveBeenNthCalledWith(1, 'f');
		expect(changeHandler).toHaveBeenNthCalledWith(2, 'fo');
		expect(changeHandler).toHaveBeenNthCalledWith(3, 'foo');

		await expect.element(baseInput).toHaveValue('foo');
		await expect.element(controlInput).toHaveValue('foo');

		await userEvent.click(resetButton);
		await expect.element(baseInput).toHaveValue('');
		await expect.element(controlInput).toHaveValue('');

		await userEvent.type(baseInput, 'bar');
		expect(changeHandler).toHaveBeenNthCalledWith(4, 'b');
		expect(changeHandler).toHaveBeenNthCalledWith(5, 'ba');
		expect(changeHandler).toHaveBeenNthCalledWith(6, 'bar');

		await expect.element(baseInput).toHaveValue('bar');
		await expect.element(controlInput).toHaveValue('bar');

		const input = getElement(baseInput, HTMLTextAreaElement);

		input.value = 'hello world';
		await expect.element(baseInput).toHaveValue('hello world');
		await expect.element(controlInput).not.toHaveValue('hello world');

		input.dataset.conform = 'test';
		await expect.element(baseInput).toHaveValue('hello world');
		await expect.element(controlInput).toHaveValue('hello world');
	});

	it('supports JSON-backed standard controls with form serialization', async () => {
		function JsonForm() {
			const { form, fields, intent } = useForm({
				defaultValue: {
					json: {
						foo: 'bar',
					},
				},
				serialize(value, context) {
					if (context.name === 'json') {
						return typeof value === 'string' || value == null
							? value
							: JSON.stringify(value);
					}

					return context.defaultSerialize(value);
				},
				onValidate({ error }) {
					return error;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});

			return (
				<form {...form.props}>
					<CustomControl
						name={fields.json.name}
						label="JSON payload"
						defaultValue={fields.json.defaultValue}
						parse={(payload) => {
							if (typeof payload !== 'string') {
								return null;
							}

							try {
								return JSON.parse(payload) as { foo: string };
							} catch {
								return null;
							}
						}}
						serialize={(value) => JSON.stringify(value)}
						changeButtonValue={{ foo: 'baz' }}
					/>
					<button
						type="button"
						onClick={() =>
							intent.update({
								name: fields.json.name,
								value: { foo: 'qux' },
							})
						}
					>
						Update
					</button>
					<button type="button" onClick={() => intent.reset()}>
						Reset
					</button>
				</form>
			);
		}

		const screen = await render(<JsonForm />);
		const formElement = screen.container.querySelector('form');
		const payload = screen.getByLabelText('JSON payload');

		await expect.element(payload).toHaveTextContent('{"foo":"bar"}');
		await expect.element(formElement).toHaveFormValues({
			json: '{"foo":"bar"}',
		});

		await userEvent.click(screen.getByText('Change'));

		await expect.element(payload).toHaveTextContent('{"foo":"baz"}');
		await expect.element(formElement).toHaveFormValues({
			json: '{"foo":"baz"}',
		});

		await userEvent.click(screen.getByText('Update'));

		await expect.element(payload).toHaveTextContent('{"foo":"qux"}');
		await expect.element(formElement).toHaveFormValues({
			json: '{"foo":"qux"}',
		});

		await userEvent.click(screen.getByText('Reset'));

		await expect.element(payload).toHaveTextContent('{"foo":"bar"}');
		await expect.element(formElement).toHaveFormValues({
			json: '{"foo":"bar"}',
		});
	});

	it('supports emulating a fieldset', async () => {
		const screen = await render(
			<Form>
				<CustomControl
					type="fieldset"
					name="nested.list"
					label="List value"
					defaultValue={[{ key: '', value: '' }]}
					parse={(value) => {
						if (
							!Array.isArray(value) ||
							!value.every(
								(item): item is { key: string; value: string } =>
									typeof item === 'object' &&
									item !== null &&
									'key' in item &&
									'value' in item,
							)
						) {
							throw new Error('Invalid payload');
						}

						return value;
					}}
					changeButtonValue={[
						{ key: 'a', value: 'apple' },
						{ key: 'b', value: 'banana' },
					]}
				/>
			</Form>,
		);
		const formElement = screen.container.querySelector('form');
		const listValue = screen.getByLabelText('List value');
		const changeButton = screen.getByText('Change');
		const clearButton = screen.getByText('Clear');
		const resetButton = screen.getByText('Reset');

		await expect
			.element(listValue)
			.toHaveTextContent(JSON.stringify([{ key: '', value: '' }]));
		await expect.element(formElement).toHaveFormValues({
			'nested.list[0].key': '',
			'nested.list[0].value': '',
		});

		await userEvent.click(changeButton);
		await expect.element(listValue).toHaveTextContent(
			JSON.stringify([
				{ key: 'a', value: 'apple' },
				{ key: 'b', value: 'banana' },
			]),
		);
		await expect.element(formElement).toHaveFormValues({
			'nested.list[0].key': 'a',
			'nested.list[0].value': 'apple',
			'nested.list[1].key': 'b',
			'nested.list[1].value': 'banana',
		});

		await userEvent.click(resetButton);
		await expect
			.element(listValue)
			.toHaveTextContent(JSON.stringify([{ key: '', value: '' }]));
		await expect.element(formElement).toHaveFormValues({
			'nested.list[0].key': '',
			'nested.list[0].value': '',
		});

		await userEvent.click(changeButton);

		await userEvent.click(clearButton);
		await expect.element(listValue).toHaveTextContent('null');
		await expect.element(formElement).toHaveFormValues({});
	});

	it('resets a fieldset to its latest default value', async () => {
		function TestForm(props: { defaultValue: { name: string } }) {
			const control = useControl({
				defaultValue: props.defaultValue,
				parse(payload) {
					return payload;
				},
			});

			return (
				<Form>
					<BaseControl
						type="fieldset"
						name="profile"
						ref={control.register}
						defaultValue={control.defaultValue}
					/>
					<button
						type="button"
						onClick={() => control.change({ name: 'Draft' })}
					>
						Change profile
					</button>
					<output aria-label="Profile state">
						{JSON.stringify(control.payload)}
					</output>
				</Form>
			);
		}

		const screen = await render(
			<TestForm defaultValue={{ name: 'Initial' }} />,
		);
		const formElement = screen.container.querySelector('form');
		const state = screen.getByLabelText('Profile state');

		await userEvent.click(screen.getByText('Change profile'));
		await expect.element(state).toHaveTextContent('{"name":"Draft"}');

		await screen.rerender(<TestForm defaultValue={{ name: 'Updated' }} />);
		await expect.element(state).toHaveTextContent('{"name":"Draft"}');

		await userEvent.click(screen.getByText('Reset'));
		await expect.element(state).toHaveTextContent('{"name":"Updated"}');
		await expect.element(formElement).toHaveFormValues({
			'profile.name': 'Updated',
		});
	});

	it('restores a fieldset before form data subscribers read a native reset', async () => {
		function Preview(props: {
			formRef: React.RefObject<HTMLFormElement | null>;
		}) {
			const name = useFormData(props.formRef, (formData) =>
				formData.get('profile.name'),
			);

			return <output aria-label="Form data">{String(name)}</output>;
		}

		function Profile(props: {
			formRef: React.RefObject<HTMLFormElement | null>;
		}) {
			const control = useControl({
				defaultValue: { name: 'Initial' },
				parse(payload) {
					return payload;
				},
			});

			return (
				<>
					<BaseControl
						type="fieldset"
						name="profile"
						ref={control.register}
						defaultValue={control.defaultValue}
					/>
					<button
						type="button"
						onClick={() => control.change({ name: 'Draft' })}
					>
						Change profile
					</button>
					<button
						type="button"
						onClick={() => {
							props.formRef.current?.reset();
							control.change({ name: 'Next', city: 'Paris' });
						}}
					>
						Reset and change profile
					</button>
					<output aria-label="Profile state">
						{JSON.stringify(control.payload)}
					</output>
				</>
			);
		}

		function TestForm() {
			const formRef = useRef<HTMLFormElement>(null);

			return (
				<form ref={formRef}>
					{/* Subscribes to form updates before the control does */}
					<Preview formRef={formRef} />
					<Profile formRef={formRef} />
					<button type="reset">Reset</button>
				</form>
			);
		}

		const screen = await render(<TestForm />);
		const formElement = screen.container.querySelector('form');
		const state = screen.getByLabelText('Profile state');
		const formData = screen.getByLabelText('Form data');

		await userEvent.click(screen.getByText('Change profile'));
		await expect.element(state).toHaveTextContent('{"name":"Draft"}');
		await expect.element(formData).toHaveTextContent('Draft');

		await userEvent.click(screen.getByText('Reset'));
		await expect.element(state).toHaveTextContent('{"name":"Initial"}');
		await expect.element(formData).toHaveTextContent('Initial');

		// A change made right after the reset is kept
		await userEvent.click(screen.getByText('Change profile'));
		await expect.element(state).toHaveTextContent('{"name":"Draft"}');
		await userEvent.click(screen.getByText('Reset and change profile'));
		// Let deferred reset handling run before checking the change is kept
		await new Promise((resolve) => setTimeout(resolve, 0));
		await expect
			.element(state)
			.toHaveTextContent('{"name":"Next","city":"Paris"}');
		await expect.element(formElement).toHaveFormValues({
			'profile.name': 'Next',
			'profile.city': 'Paris',
		});
	});

	it('handles a native reset that other listeners cancel or stop', async (ctx) => {
		function TestForm() {
			const control = useControl({
				defaultValue: { name: 'Initial' },
				parse(payload) {
					return payload;
				},
			});

			return (
				<Form>
					<BaseControl
						type="fieldset"
						name="profile"
						ref={control.register}
						defaultValue={control.defaultValue}
					/>
					<button
						type="button"
						onClick={() => control.change({ name: 'Draft', city: 'Paris' })}
					>
						Change profile
					</button>
					<output aria-label="Profile state">
						{JSON.stringify(control.payload)}
					</output>
				</Form>
			);
		}

		const cancelReset = (event: Event) => event.preventDefault();
		const stopReset = (event: Event) => event.stopPropagation();
		ctx.onTestFinished(() => {
			window.removeEventListener('reset', cancelReset);
			window.removeEventListener('reset', stopReset, true);
		});

		const screen = await render(<TestForm />);
		const formElement = screen.container.querySelector('form')!;
		const state = screen.getByLabelText('Profile state');
		const draft = '{"name":"Draft","city":"Paris"}';
		// Let deferred reset handling run before checking the outcome
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

		await userEvent.click(screen.getByText('Change profile'));
		await expect.element(state).toHaveTextContent(draft);

		// A canceled reset leaves the fieldset untouched, even during dispatch
		window.addEventListener('reset', cancelReset);
		formElement.reset();
		expect(new FormData(formElement).get('profile.city')).toBe('Paris');
		await settle();
		await expect.element(state).toHaveTextContent(draft);
		await expect.element(formElement).toHaveFormValues({
			'profile.name': 'Draft',
			'profile.city': 'Paris',
		});
		window.removeEventListener('reset', cancelReset);

		// A canceled reset does not undo a later reset in the same task
		window.addEventListener('reset', cancelReset, { once: true });
		formElement.reset();
		formElement.reset();
		await settle();
		await expect.element(state).toHaveTextContent('{"name":"Initial"}');
		await expect.element(formElement).toHaveFormValues({
			'profile.name': 'Initial',
		});

		// A reset that another window listener stops still applies
		await userEvent.click(screen.getByText('Change profile'));
		await expect.element(state).toHaveTextContent(draft);
		window.addEventListener('reset', stopReset, true);
		await userEvent.click(screen.getByText('Reset'));
		await expect.element(state).toHaveTextContent('{"name":"Initial"}');
		await expect.element(formElement).toHaveFormValues({
			'profile.name': 'Initial',
		});
	});

	it('resets every fieldset in a form together', async () => {
		const seen: string[] = [];

		function Preview(props: {
			formRef: React.RefObject<HTMLFormElement | null>;
		}) {
			const names = useFormData(
				props.formRef,
				(formData) => `${formData.get('a.name')}|${formData.get('b.name')}`,
			);

			seen.push(String(names));

			return null;
		}

		function Profile(props: { name: string }) {
			const control = useControl({
				defaultValue: { name: 'Initial' },
				parse(payload) {
					return payload;
				},
			});

			return (
				<>
					<BaseControl
						type="fieldset"
						name={props.name}
						ref={control.register}
						defaultValue={control.defaultValue}
					/>
					<button
						type="button"
						onClick={() => control.change({ name: 'Draft', city: 'Paris' })}
					>
						Change {props.name}
					</button>
				</>
			);
		}

		function TestForm() {
			const formRef = useRef<HTMLFormElement>(null);

			return (
				<form ref={formRef}>
					<Preview formRef={formRef} />
					<Profile name="a" />
					<Profile name="b" />
				</form>
			);
		}

		const screen = await render(<TestForm />);
		const formElement = screen.container.querySelector('form')!;

		await userEvent.click(screen.getByText('Change a'));
		await userEvent.click(screen.getByText('Change b'));
		await vi.waitFor(() => expect(seen[seen.length - 1]).toBe('Draft|Draft'));

		seen.length = 0;
		formElement.reset();
		await vi.waitFor(() =>
			expect(seen[seen.length - 1]).toBe('Initial|Initial'),
		);
		expect(seen).not.toContain('Initial|Draft');
		expect(seen).not.toContain('Draft|Initial');
		await expect.element(formElement).toHaveFormValues({
			'a.name': 'Initial',
			'b.name': 'Initial',
		});
	});

	it('keeps a fieldset draft that is moved or replaced during a reset', async () => {
		function TestForm() {
			const [formId, setFormId] = useState('first');
			const [key, setKey] = useState(0);
			const control = useControl({
				defaultValue: { name: 'Initial' },
				parse(payload) {
					return payload;
				},
			});

			return (
				<>
					<form id="first" />
					<form id="second" />
					<BaseControl
						key={key}
						type="fieldset"
						name="profile"
						form={formId}
						ref={control.register}
						defaultValue={control.defaultValue}
					/>
					<button
						type="button"
						onClick={() => control.change({ name: 'Draft', city: 'Paris' })}
					>
						Change profile
					</button>
					<button
						type="button"
						onClick={() => {
							document.forms.namedItem('first')?.reset();
							flushSync(() => setFormId('second'));
						}}
					>
						Reset and move
					</button>
					<button
						type="button"
						onClick={() => {
							document.forms.namedItem('second')?.reset();
							flushSync(() => setKey((key) => key + 1));
						}}
					>
						Reset and replace
					</button>
					<output aria-label="Profile state">
						{JSON.stringify(control.payload)}
					</output>
				</>
			);
		}

		const screen = await render(<TestForm />);
		const state = screen.getByLabelText('Profile state');
		const draft = '{"name":"Draft","city":"Paris"}';

		await userEvent.click(screen.getByText('Change profile'));
		await expect.element(state).toHaveTextContent(draft);

		// Let deferred reset handling run before checking the draft is kept
		const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
		// The inputs join the form through the form attribute, which FormData includes
		const getSecondFormValues = () =>
			Object.fromEntries(new FormData(document.forms.namedItem('second')!));

		await userEvent.click(screen.getByText('Reset and move'));
		await settle();
		await expect.element(state).toHaveTextContent(draft);
		expect(getSecondFormValues()).toEqual({
			'profile.name': 'Draft',
			'profile.city': 'Paris',
		});

		await userEvent.click(screen.getByText('Reset and replace'));
		await settle();
		await expect.element(state).toHaveTextContent(draft);
		expect(getSecondFormValues()).toEqual({
			'profile.name': 'Draft',
			'profile.city': 'Paris',
		});
	});

	it('updates fieldset value on form update and reset', async () => {
		class Address {
			details: {
				street: string;
				city: string;
			};

			constructor(street: string, city: string) {
				this.details = { street, city };
			}

			toString() {
				return [this.details.street, this.details.city].join(', ');
			}
		}

		function AddressForm(props: {
			id?: string;
			updateButton?: {
				action: string;
				name?: string;
				value: unknown;
			};
			formKey?: string;
		}) {
			const { form, intent } = useForm({
				id: props.id,
				key: props.formKey,
				onValidate({ error }) {
					return error;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});

			return (
				<form {...form.props}>
					<input type="text" name="others" />
					<CustomControl
						type="fieldset"
						name="address"
						label="Address value"
						defaultValue={{ street: '', city: '' }}
						parse={(value) => {
							if (
								typeof value !== 'object' ||
								value === null ||
								!('street' in value) ||
								!('city' in value) ||
								typeof value.street !== 'string' ||
								typeof value.city !== 'string'
							) {
								throw new Error('Invalid payload');
							}

							return new Address(value.street, value.city);
						}}
						serialize={(value: Address) => {
							const address = value.toString();
							const [street = '', city = ''] = address.split(', ');

							return { street, city };
						}}
						changeButtonValue={new Address('123 Main St', 'Anytown')}
					/>
					<button type="submit">Submit</button>
					<button
						type="button"
						onClick={() =>
							intent.update({
								name: props.updateButton?.name,
								value: props.updateButton?.value ?? null,
							})
						}
					>
						{props.updateButton?.action ?? 'Clear'}
					</button>
					<button type="button" onClick={() => intent.reset()}>
						Reset
					</button>
				</form>
			);
		}

		const screen = await render(
			<AddressForm
				formKey="foo"
				updateButton={{
					action: 'Use default address',
					name: 'address',
					value: { street: '456 Elm St', city: 'Othertown' },
				}}
			/>,
		);
		const formElement = screen.container.querySelector('form');
		const addressValue = screen.getByLabelText('Address value');
		const changeButton = screen.getByText('Change');
		const defaultAddressButton = screen.getByText('Use default address');
		const resetButton = screen.getByText('Reset');

		await expect
			.element(addressValue)
			.toHaveTextContent(JSON.stringify(new Address('', '')));
		await expect.element(formElement).toHaveFormValues({
			'address.street': '',
			'address.city': '',
		});

		await userEvent.click(changeButton);

		await expect
			.element(addressValue)
			.toHaveTextContent(JSON.stringify(new Address('123 Main St', 'Anytown')));
		await expect.element(formElement).toHaveFormValues({
			'address.street': '123 Main St',
			'address.city': 'Anytown',
		});

		await userEvent.click(resetButton);

		await expect
			.element(addressValue)
			.toHaveTextContent(JSON.stringify(new Address('', '')));
		await expect.element(formElement).toHaveFormValues({
			'address.street': '',
			'address.city': '',
		});

		await userEvent.click(defaultAddressButton);

		await expect
			.element(addressValue)
			.toHaveTextContent(
				JSON.stringify(new Address('456 Elm St', 'Othertown')),
			);
		await expect.element(formElement).toHaveFormValues({
			'address.street': '456 Elm St',
			'address.city': 'Othertown',
		});

		await screen.rerender(
			<AddressForm
				formKey="bar"
				updateButton={{
					action: 'Update others',
					name: 'others',
					value: 'some value',
				}}
			/>,
		);

		const updateOthersButton = screen.getByText('Update others');

		await expect
			.element(addressValue)
			.toHaveTextContent(JSON.stringify(new Address('', '')));
		await expect.element(formElement).toHaveFormValues({
			'address.street': '',
			'address.city': '',
			others: '',
		});

		await userEvent.click(changeButton);

		await expect
			.element(addressValue)
			.toHaveTextContent(JSON.stringify(new Address('123 Main St', 'Anytown')));
		await expect.element(formElement).toHaveFormValues({
			'address.street': '123 Main St',
			'address.city': 'Anytown',
			others: '',
		});

		await userEvent.click(updateOthersButton);

		await expect
			.element(addressValue)
			.toHaveTextContent(JSON.stringify(new Address('123 Main St', 'Anytown')));
		await expect.element(formElement).toHaveFormValues({
			'address.street': '123 Main St',
			'address.city': 'Anytown',
			others: 'some value',
		});
	});

	it('applies a structural change after an internal reset', async () => {
		function TestForm() {
			const { form, fields, intent } = useForm({
				defaultValue: { items: ['one'] },
				onValidate({ error }) {
					return error;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});
			const items = useControl({
				defaultValue: fields.items.defaultPayload,
				parse: (payload) => payload,
			});

			return (
				<form {...form.props}>
					<BaseControl
						type="fieldset"
						name={fields.items.name}
						ref={items.register}
						defaultValue={items.defaultValue}
					/>
					<button type="button" onClick={() => items.change(['one', 'two'])}>
						Change items
					</button>
					<button type="button" onClick={() => intent.reset()}>
						Reset items
					</button>
					<output aria-label="Items state">
						{JSON.stringify(items.payload)}
					</output>
				</form>
			);
		}

		const screen = await render(<TestForm />);
		const formElement = screen.container.querySelector('form');
		const state = screen.getByLabelText('Items state');
		const changeButton = screen.getByText('Change items');

		await expect.element(state).toHaveTextContent(JSON.stringify(['one']));

		await userEvent.click(changeButton);
		await expect
			.element(state)
			.toHaveTextContent(JSON.stringify(['one', 'two']));

		await userEvent.click(screen.getByText('Reset items'));
		await expect.element(state).toHaveTextContent(JSON.stringify(['one']));

		await userEvent.click(changeButton);
		await expect
			.element(state)
			.toHaveTextContent(JSON.stringify(['one', 'two']));
		await expect.element(formElement).toHaveFormValues({
			'items[0]': 'one',
			'items[1]': 'two',
		});
	});

	it('syncs a structural default from a server target value', async () => {
		function TestForm(props: { lastResult?: SubmissionResult<string[]> }) {
			const { form, fields } = useForm({
				defaultValue: {
					address: { street: '123 Main St' },
				},
				lastResult: props.lastResult,
				onValidate({ error }) {
					return error;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});
			const address = useControl({
				defaultValue: fields.address.defaultPayload,
				parse: (payload) => payload,
			});

			return (
				<form {...form.props}>
					<BaseControl
						type="fieldset"
						name={fields.address.name}
						ref={address.register}
						defaultValue={address.defaultValue}
					/>
					<button
						type="button"
						onClick={() =>
							address.change({
								street: 'User draft',
								city: 'Drafttown',
							})
						}
					>
						Change address
					</button>
					<output aria-label="Address state">
						{JSON.stringify({
							payload: address.payload,
							defaultValue: address.defaultValue,
						})}
					</output>
				</form>
			);
		}

		const screen = await render(<TestForm />);
		const formElement = screen.container.querySelector('form');
		const state = screen.getByLabelText('Address state');

		await expect.element(state).toHaveTextContent(
			JSON.stringify({
				payload: { street: '123 Main St' },
				defaultValue: { street: '123 Main St' },
			}),
		);

		await userEvent.click(screen.getByText('Change address'));

		await expect.element(state).toHaveTextContent(
			JSON.stringify({
				payload: { street: 'User draft', city: 'Drafttown' },
				defaultValue: { street: 'User draft', city: 'Drafttown' },
			}),
		);

		const lastResult = report(
			parseSubmission(new FormData(formElement ?? undefined)),
			{
				targetValue: {
					address: { street: '123 Main St' },
				},
			},
		);

		// The target intentionally matches the value from before change(). Value
		// comparison cannot distinguish this update from the original default.
		await screen.rerender(<TestForm lastResult={lastResult} />);

		await expect.element(state).toHaveTextContent(
			JSON.stringify({
				payload: { street: '123 Main St' },
				defaultValue: { street: '123 Main St' },
			}),
		);
		await expect.element(formElement).toHaveFormValues({
			'address.street': '123 Main St',
		});

		await userEvent.click(screen.getByText('Change address'));

		const formData = new FormData(formElement ?? undefined);
		const nextResult = report(parseSubmission(formData), {
			targetValue: {
				address: {
					street: '456 Elm St',
					city: 'Othertown',
					contacts: ['Jane'],
				},
			},
		});

		await screen.rerender(<TestForm lastResult={nextResult} />);

		await expect.element(state).toHaveTextContent(
			JSON.stringify({
				payload: {
					street: '456 Elm St',
					city: 'Othertown',
					contacts: ['Jane'],
				},
				defaultValue: {
					street: '456 Elm St',
					city: 'Othertown',
					contacts: ['Jane'],
				},
			}),
		);
		await expect.element(formElement).toHaveFormValues({
			'address.street': '456 Elm St',
			'address.city': 'Othertown',
			'address.contacts[0]': 'Jane',
		});
	});

	it('supports resetting the input after initialized with a different default value', async () => {
		const changeHandler = vi.fn();

		function TestComponent() {
			const control = useControl({
				defaultValue: 'Hello',
			});
			return (
				<div onChange={changeHandler}>
					<button
						type="button"
						aria-label="reset button"
						onClick={() => control.change(null)}
					>
						Reset
					</button>
					<input aria-label="base input" ref={control.register} type="text" />
				</div>
			);
		}

		const screen = await render(
			<Form>
				<TestComponent />
			</Form>,
		);

		const baseInput = screen.getByLabelText('base input');
		const resetButton = screen.getByLabelText('reset button');

		// Verify initial value
		await expect.element(baseInput).toHaveValue('Hello');

		// Click reset button which calls control.change('')
		await userEvent.click(resetButton);

		// Value should be empty
		await expect.element(baseInput).toHaveValue('');

		// onChange should have fired
		expect(changeHandler).toHaveBeenCalled();
	});

	it('syncs defaults for standard controls when form defaults change', async () => {
		function TestForm(props: {
			formKey: string;
			defaults: { title: string; enabled: string | undefined; tags: string[] };
			lastResult?: SubmissionResult<string[]>;
		}) {
			const { form, fields, intent } = useForm({
				key: props.formKey,
				defaultValue: props.defaults,
				lastResult: props.lastResult,
				onValidate({ error }) {
					return error;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});
			const title = useControl({ defaultValue: fields.title.defaultValue });
			const enabled = useControl({
				defaultChecked: fields.enabled.defaultChecked,
				value: 'on',
			});
			const tags = useControl({ defaultValue: fields.tags.defaultOptions });

			return (
				<form {...form.props}>
					<input name="title" ref={title.register} hidden />
					<input type="checkbox" name="enabled" ref={enabled.register} hidden />
					<select name="tags" ref={tags.register} multiple hidden>
						<option value="a">A</option>
						<option value="b">B</option>
						<option value="c">C</option>
					</select>
					<button
						type="button"
						onClick={() => {
							title.change('Changed');
							enabled.change(false);
							tags.change(['c']);
						}}
					>
						Change
					</button>
					<button type="button" onClick={() => intent.reset()}>
						Reset
					</button>
					<button
						type="button"
						onClick={() =>
							intent.update({ name: fields.title.name, value: 'Updated' })
						}
					>
						Update title
					</button>
					<output aria-label="Title state">
						{JSON.stringify({
							value: title.value,
							defaultValue: title.defaultValue,
						})}
					</output>
					<output aria-label="Enabled state">
						{JSON.stringify({
							checked: enabled.checked,
							defaultValue: enabled.defaultValue,
						})}
					</output>
					<output aria-label="Tags state">
						{JSON.stringify({
							options: tags.options,
							defaultValue: tags.defaultValue,
						})}
					</output>
				</form>
			);
		}

		const screen = await render(
			<TestForm
				formKey="first"
				defaults={{ title: 'First', enabled: undefined, tags: ['a'] }}
			/>,
		);
		const titleState = screen.getByLabelText('Title state');
		const enabledState = screen.getByLabelText('Enabled state');
		const tagsState = screen.getByLabelText('Tags state');

		async function expectState(expected: {
			title: { value: string; defaultValue: string };
			enabled: { checked: boolean; defaultValue: string | null };
			tags: { options: string[]; defaultValue: string[] };
		}) {
			await expect
				.element(titleState)
				.toHaveTextContent(JSON.stringify(expected.title));
			await expect
				.element(enabledState)
				.toHaveTextContent(JSON.stringify(expected.enabled));
			await expect
				.element(tagsState)
				.toHaveTextContent(JSON.stringify(expected.tags));
		}

		await expectState({
			title: { value: 'First', defaultValue: 'First' },
			enabled: { checked: false, defaultValue: null },
			tags: { options: ['a'], defaultValue: ['a'] },
		});

		await screen.rerender(
			<TestForm
				formKey="second"
				defaults={{ title: 'Second', enabled: 'on', tags: ['b'] }}
			/>,
		);

		await expectState({
			title: { value: 'Second', defaultValue: 'Second' },
			enabled: { checked: true, defaultValue: 'on' },
			tags: { options: ['b'], defaultValue: ['b'] },
		});

		await userEvent.click(screen.getByText('Change'));

		await expectState({
			title: { value: 'Changed', defaultValue: 'Second' },
			enabled: { checked: false, defaultValue: 'on' },
			tags: { options: ['c'], defaultValue: ['b'] },
		});

		await userEvent.click(screen.getByText('Reset'));

		await expectState({
			title: { value: 'Second', defaultValue: 'Second' },
			enabled: { checked: true, defaultValue: 'on' },
			tags: { options: ['b'], defaultValue: ['b'] },
		});

		await userEvent.click(screen.getByText('Update title'));

		await expectState({
			title: { value: 'Updated', defaultValue: 'Updated' },
			enabled: { checked: true, defaultValue: 'on' },
			tags: { options: ['b'], defaultValue: ['b'] },
		});

		await userEvent.click(screen.getByText('Change'));

		const formElement = screen.container.querySelector('form');
		const lastResult = report(
			parseSubmission(new FormData(formElement ?? undefined)),
			{
				error: {
					fieldErrors: {
						title: ['Invalid title'],
					},
				},
			},
		);

		await screen.rerender(
			<TestForm
				formKey="second"
				defaults={{ title: 'Second', enabled: 'on', tags: ['b'] }}
				lastResult={lastResult}
			/>,
		);

		await expectState({
			title: { value: 'Changed', defaultValue: 'Changed' },
			enabled: { checked: false, defaultValue: null },
			tags: { options: ['c'], defaultValue: ['c'] },
		});
	});

	it('does not add a render when a standard default option changes', async () => {
		const renderHandler = vi.fn();

		function DefaultValueProbe(props: { defaultValue: string }) {
			renderHandler();
			const control = useControl({ defaultValue: props.defaultValue });

			return (
				<output aria-label="Control state">
					{JSON.stringify({
						value: control.value,
						defaultValue: control.defaultValue,
					})}
				</output>
			);
		}

		const screen = await render(<DefaultValueProbe defaultValue="First" />);
		const state = screen.getByLabelText('Control state');

		await expect
			.element(state)
			.toHaveTextContent('{"value":"First","defaultValue":"First"}');
		const initialRenderCount = renderHandler.mock.calls.length;

		await screen.rerender(<DefaultValueProbe defaultValue="Second" />);

		await expect
			.element(state)
			.toHaveTextContent('{"value":"Second","defaultValue":"Second"}');
		expect(renderHandler).toHaveBeenCalledTimes(initialRenderCount + 1);
	});

	it('seeds control state from defaults on first client render', async () => {
		function TestComponent() {
			const textControl = useControl({
				defaultValue: 'Hello',
			});
			const checkboxControl = useControl({
				defaultChecked: true,
			});

			if (textControl.value !== 'Hello') {
				throw new Error(
					`Expected text control value to be 'Hello' on first render, received ${String(textControl.value)}`,
				);
			}

			if (!checkboxControl.checked) {
				throw new Error(
					`Expected checkbox control checked to be true on first render, received ${String(checkboxControl.checked)}`,
				);
			}

			return (
				<>
					<input
						aria-label="text input"
						ref={textControl.register}
						type="text"
						defaultValue="Hello"
					/>
					<input
						aria-label="checkbox input"
						ref={checkboxControl.register}
						type="checkbox"
						defaultChecked
					/>
				</>
			);
		}

		const screen = await render(
			<Form>
				<TestComponent />
			</Form>,
		);

		await expect
			.element(screen.getByLabelText('text input'))
			.toHaveValue('Hello');
		await expect.element(screen.getByLabelText('checkbox input')).toBeChecked();
	});

	it('provides access to the associated form via formRef', async () => {
		const handleRender = vi.fn();
		await render(
			<Form id="example">
				<Input onRender={handleRender} defaultValue="" />
			</Form>,
		);

		await vi.waitFor(() => {
			expect(handleRender).toHaveBeenCalled();
		});

		// Verify the formRef is the actual form element
		expect(handleRender).toHaveBeenCalledWith(
			document.forms.namedItem('example'),
		);
	});

	it('preserves DOM defaultValue when no value is provided to useControl', async () => {
		function InputWithDOMDefaultValue() {
			const control = useControl();
			return (
				<div>
					<input
						aria-label="base input"
						ref={control.register}
						defaultValue="Hello World"
					/>
					<input
						aria-label="control input"
						value={control.value ?? ''}
						onChange={(e) => control.change(e.target.value)}
					/>
				</div>
			);
		}

		const screen = await render(
			<Form>
				<InputWithDOMDefaultValue />
			</Form>,
		);

		const baseInput = screen.getByLabelText('base input');
		const controlInput = screen.getByLabelText('control input');

		await expect.element(baseInput).toHaveValue('Hello World');
		await expect.element(controlInput).toHaveValue('Hello World');
	});
});
