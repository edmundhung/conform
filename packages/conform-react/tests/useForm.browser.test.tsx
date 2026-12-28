/// <reference types="@vitest/browser/matchers" />
import { describe, test, expect, vi } from 'vitest';
import { type RenderResult, render } from 'vitest-browser-react';
import { Locator, userEvent, server } from 'vitest/browser';
import { createPortal } from 'react-dom';
import { startTransition, useState } from 'react';
import type { FormEvent, FormEventHandler, ReactNode } from 'react';
import { parse } from '@conform-to/dom';
import { useForm as useLegacyForm } from '../index';
import {
	type FormValue,
	type FormError,
	type FormOptions,
	type SubmissionResult,
	defineIntent,
	defineCustomState,
	useForm as useFormDefault,
	report,
	parseSubmission,
	isDirty,
	configureForms,
} from '../future';
import { expectErrorMessage, expectNoErrorMessages } from './helpers';
import { isGlobalInstance } from '@conform-to/dom';
import { getPathArray, updatePathIndex, updatePathValue } from '../future/util';

type MockSchema<Shape = any> = {
	__brand: 'mockSchema';
	fields: Record<
		keyof Shape,
		{ required?: boolean; minLength?: number; accept?: string }
	>;
};

declare module '../future' {
	interface CustomSchemaTypes<Schema> {
		input: Schema extends MockSchema<infer Input> ? Input : never;
		output: Schema extends MockSchema<infer Output> ? Output : never;
		options: Schema extends MockSchema
			? {
					// Makes error messages uppercase
					uppercase?: boolean;
				}
			: never;
	}
}

const configured = configureForms();

const testCases: Array<{ name: string; useForm: typeof useFormDefault }> = [
	{ name: 'default', useForm: useFormDefault },
	{ name: 'configureForms', useForm: configured.useForm },
];

describe.each(testCases)('future export: $name', ({ useForm }) => {
	type Schema = {
		title: string;
		category?: string;
		description: string;
		tasks: Array<{ content: string; completed: boolean }>;
		confirmed: boolean;
	};

	function validateForm(value: Record<string, FormValue>) {
		const error: FormError<string[]> = {
			formErrors: null,
			fieldErrors: {},
		};

		if (!value.title) {
			error.fieldErrors.title = ['Title is required'];
		} else if (
			typeof value.title === 'string' &&
			value.title.startsWith('invalid')
		) {
			error.fieldErrors.title = ['Title is invalid'];
		}

		if (!value.description) {
			error.fieldErrors.description = ['Description is required'];
		} else if (
			typeof value.description === 'string' &&
			value.description.startsWith('invalid')
		) {
			error.fieldErrors.description = ['Description is invalid'];
		}

		if (!value.confirmed) {
			error.fieldErrors.confirmed = ['Confirmation is required'];
		}

		if (!Array.isArray(value.tasks)) {
			error.fieldErrors.tasks = ['Tasks are required'];
		} else {
			for (let i = 0; i < value.tasks.length; i++) {
				const task = value.tasks[i];

				if (
					task === null ||
					typeof task !== 'object' ||
					Array.isArray(task) ||
					isGlobalInstance(task, 'File')
				) {
					error.fieldErrors[`tasks[${i}]`] = ['Task is invalid'];
					continue;
				}
				if (!task.content) {
					error.fieldErrors[`tasks[${i}].content`] = [
						'Task content is required',
					];
				}
			}
		}

		return {
			error,
			value: value as unknown as Schema,
		};
	}

	function Form({
		formKey,
		children,
		...props
	}: Partial<FormOptions<Schema, string[], Schema>> & {
		formKey?: string;
		children?: ReactNode;
	}) {
		const { form, fields, intent } = useForm<Schema, string[], Schema>({
			key: formKey,
			onValidate({ payload }) {
				return validateForm(payload);
			},
			onSubmit(event) {
				event.preventDefault();
			},
			...props,
		});

		return (
			<form {...form.props}>
				{children}
				<input
					name={fields.title.name}
					defaultValue={fields.title.defaultValue}
					aria-label="Title"
					aria-describedby={fields.title.ariaDescribedBy}
				/>
				<div id={fields.title.errorId}>
					{fields.title.errors?.join(', ') ?? 'n/a'}
				</div>
				<textarea
					name={fields.description.name}
					defaultValue={fields.description.defaultValue}
					aria-label="Description"
					aria-describedby={fields.description.ariaDescribedBy}
				/>
				<div id={fields.description.errorId}>
					{fields.description.errors?.join(', ') ?? 'n/a'}
				</div>
				<select
					name={fields.category.name}
					defaultValue={fields.category.defaultValue}
					aria-label="Category"
					aria-describedby={fields.category.ariaDescribedBy}
				>
					<option value="">Select a category</option>
					<option value="personal">Personal</option>
					<option value="work">Work</option>
				</select>
				<div id={fields.category.errorId}>
					{fields.category.errors?.join(', ') ?? 'n/a'}
				</div>
				{fields.tasks.getFieldList().map((task, index) => {
					const taskField = task.getFieldset();

					return (
						<div key={task.key}>
							<input
								name={taskField.content.name}
								defaultValue={taskField.content.defaultValue}
								aria-label={`Task #${index + 1} Content`}
								aria-describedby={taskField.content.ariaDescribedBy}
							/>
							<div id={taskField.content.errorId}>
								{taskField.content.errors?.join(', ') ?? 'n/a'}
							</div>
							<input
								type="checkbox"
								name={taskField.completed.name}
								defaultChecked={taskField.completed.defaultChecked}
								aria-label={`Task #${index + 1} Completed`}
								aria-describedby={taskField.completed.ariaDescribedBy}
							/>
							<div id={taskField.completed.errorId}>
								{taskField.completed.errors?.join(', ') ?? 'n/a'}
							</div>
							<button
								type="button"
								onClick={() =>
									intent.remove({ name: fields.tasks.name, index })
								}
							>
								Remove Task #{index + 1}
							</button>
							<button
								type="button"
								onClick={() =>
									intent.reorder({
										name: fields.tasks.name,
										from: index,
										to: 0,
									})
								}
							>
								Move Task #{index + 1} to Top
							</button>
						</div>
					);
				})}
				<label>
					<input
						type="checkbox"
						name={fields.confirmed.name}
						defaultChecked={fields.confirmed.defaultChecked}
						aria-describedby={
							!fields.confirmed.valid ? fields.confirmed.errorId : undefined
						}
					/>
					Confirmed
				</label>
				<div id={fields.confirmed.errorId}>
					{fields.confirmed.errors?.join(', ') ?? 'n/a'}
				</div>
				<input
					type="hidden"
					name="controlled-hidden-input"
					value="controlled-value"
					aria-label="Controlled Hidden Input"
				/>
				<input
					type="hidden"
					name="uncontrolled-hidden-input"
					defaultValue="uncontrolled-value"
					aria-label="Uncontrolled Hidden Input"
				/>
				<button>Submit</button>
				<button type="button" onClick={() => intent.reset()}>
					Reset
				</button>
				<button
					type="button"
					onClick={() => intent.reset({ defaultValue: null })}
				>
					Clear
				</button>
				<button
					type="button"
					onClick={() =>
						intent.reset({
							defaultValue: {
								title: 'Reset Title',
								description: 'Reset Description',
								tasks: [
									{ content: 'Reset Task 1', completed: false },
									{ content: 'Reset Task 2', completed: true },
								],
								confirmed: true,
							},
						})
					}
				>
					Reset to Custom Value
				</button>
				<button type="button" onClick={() => intent.validate()}>
					Validate Form
				</button>
				<button type="button" onClick={() => intent.validate('description')}>
					Validate Description
				</button>
				<button
					type="button"
					onClick={() =>
						intent.update({ name: fields.description.name, value: '' })
					}
				>
					Update Description
				</button>
				<button
					type="button"
					onClick={() =>
						intent.update({
							value: {
								title: 'Foo',
								description: 'Bar',
								tasks: [
									{ content: 'Baz', completed: true },
									{ content: 'Qux', completed: false },
								],
							},
						})
					}
				>
					Update Form
				</button>
				<button
					type="button"
					onClick={() =>
						intent.insert({
							name: fields.tasks.name,
						})
					}
				>
					Insert Task
				</button>
				<button
					type="button"
					onClick={() =>
						intent.insert({
							name: fields.tasks.name,
							defaultValue: {
								content: 'Urgent Task',
								completed: true,
							},
							index: 0,
						})
					}
				>
					Insert Urgent Task
				</button>
				<button
					type="button"
					onClick={() => {
						intent.update({
							value: {
								title: 'Form Update Title',
								description: 'Form Update Description',
								tasks: [
									{ content: 'Form Task 1', completed: true },
									{ content: 'Form Task 2', completed: false },
								],
							},
						});
						intent.update({
							name: fields.description.name,
							value: 'Separate Description Update',
						});
						intent.update({
							name: fields.tasks.name,
							index: 0,
							value: { content: 'Separate Task Update', completed: true },
						});
					}}
				>
					Multiple Updates
				</button>
				<button
					type="button"
					onClick={() => {
						intent.reset();
						intent.validate();
					}}
				>
					Reset then Validate
				</button>
				<button
					type="button"
					onClick={() => {
						intent.insert({ name: fields.tasks.name, index: 0 });
						intent.remove({ name: fields.tasks.name, index: 1 });
						intent.reorder({ name: fields.tasks.name, from: 0, to: 1 });
					}}
				>
					Insert Remove Reorder
				</button>
			</form>
		);
	}

	function getForm(screen: RenderResult) {
		return {
			title: screen.getByLabelText('Title'),
			description: screen.getByLabelText('Description'),
			category: screen.getByLabelText('Category'),
			confirmed: screen.getByLabelText('Confirmed'),
			controlledHiddenInput: screen.getByLabelText('Controlled Hidden Input', {
				exact: true,
			}),
			uncontrolledHiddenInput: screen.getByLabelText(
				'Uncontrolled Hidden Input',
				{ exact: true },
			),
			submitButton: screen.getByRole('button', { name: 'Submit' }),
			resetButton: screen.getByRole('button', { name: 'Reset', exact: true }),
			clearButton: screen.getByRole('button', { name: 'Clear' }),
			resetToCustomValueButton: screen.getByRole('button', {
				name: 'Reset to Custom Value',
			}),
			validateFormButton: screen.getByRole('button', {
				name: 'Validate Form',
			}),
			validateDescriptionButton: screen.getByRole('button', {
				name: 'Validate Description',
			}),
			updateDescriptionButton: screen.getByRole('button', {
				name: 'Update Description',
			}),
			updateFormButton: screen.getByRole('button', {
				name: 'Update Form',
			}),
			insertUrgentTaskButton: screen.getByRole('button', {
				name: 'Insert Urgent Task',
			}),
			insertTaskButton: screen.getByRole('button', {
				name: 'Insert Task',
			}),
			multipleUpdatesButton: screen.getByRole('button', {
				name: 'Multiple Updates',
			}),
			resetThenValidateButton: screen.getByRole('button', {
				name: 'Reset then Validate',
			}),
			insertRemoveReorderButton: screen.getByRole('button', {
				name: 'Insert Remove Reorder',
			}),
			getFormData(submitterLocator?: Locator) {
				const formElement = screen.container.querySelector('form');
				const submitter = submitterLocator?.element();

				if (formElement && (!submitter || submitter instanceof HTMLElement)) {
					return new FormData(formElement, submitter);
				}

				throw new Error('Form element / Submitter element not found');
			},
		};
	}

	function getTaskFieldset(screen: RenderResult, order: number) {
		return {
			content: screen.getByLabelText(`Task #${order} Content`),
			completed: screen.getByLabelText(`Task #${order} Completed`),
			removeButton: screen.getByRole('button', {
				name: `Remove Task #${order}`,
			}),
			moveToTopButton: screen.getByRole('button', {
				name: `Move Task #${order} to Top`,
			}),
		};
	}

	test('applies the targetValue option passed to submit update', async () => {
		function SubmitUpdateForm() {
			const { form, fields } = useForm<
				{ title: string },
				string[],
				{ title: string }
			>({
				defaultValue: { title: 'Initial title' },
				onValidate({ payload }) {
					return {
						error: null,
						value: { title: String(payload.title ?? '') },
					};
				},
				onSubmit(event, { value, update }) {
					event.preventDefault();

					update({ reset: true, targetValue: value });
				},
			});

			return (
				<form {...form.props}>
					<label htmlFor={fields.title.id}>Submit update title</label>
					<input
						id={fields.title.id}
						name={fields.title.name}
						defaultValue={fields.title.defaultValue}
					/>
					<button>Save</button>
				</form>
			);
		}

		const screen = await render(<SubmitUpdateForm />);
		const title = screen.getByLabelText('Submit update title');

		await userEvent.clear(title);
		await userEvent.type(title, 'Updated title');
		await userEvent.click(screen.getByRole('button', { name: 'Save' }));
		await expect.element(title).toHaveValue('Updated title');
	});

	test('ignores update() after the form is edited', async () => {
		let deliverResult!: () => void;
		const screen = await render(
			<Form
				onValidate={() => null}
				onSubmit={(event, { update }) => {
					event.preventDefault();
					deliverResult = () =>
						update({ error: { fieldErrors: { title: ['Server error'] } } });
				}}
			>
				<label>
					<input type="checkbox" name="extra" />
					Extra
				</label>
				<button type="button" onClick={() => deliverResult()}>
					Deliver result
				</button>
			</Form>,
		);
		const form = getForm(screen);
		await userEvent.click(form.submitButton);
		await userEvent.click(screen.getByLabelText('Extra', { exact: true }));
		await userEvent.click(
			screen.getByRole('button', { name: 'Deliver result' }),
		);
		await expectNoErrorMessages(form.title);
	});

	test('ignores submit events dispatched by a form rendered in a portal', async (ctx) => {
		const portalRoot = document.createElement('div');
		const handleValidate = vi.fn(() => ({ error: null }));
		const handleSubmit = vi.fn((event: React.FormEvent<HTMLFormElement>) => {
			event.preventDefault();
		});

		document.body.appendChild(portalRoot);
		ctx.onTestFinished(() => portalRoot.remove());

		function FormWithPortal() {
			const { form } = useForm({
				onValidate: handleValidate,
				onSubmit: handleSubmit,
			});

			return (
				<form {...form.props}>
					<input name="outer" defaultValue="outer value" />
					{createPortal(
						<form onSubmit={(event) => event.preventDefault()}>
							<input name="inner" defaultValue="inner value" />
							<button type="submit">Submit inner form</button>
						</form>,
						portalRoot,
					)}
				</form>
			);
		}

		const screen = await render(<FormWithPortal />);

		await userEvent.click(
			screen.getByRole('button', { name: 'Submit inner form' }),
		);

		expect(handleValidate).not.toHaveBeenCalled();
		expect(handleSubmit).not.toHaveBeenCalled();
	});

	test('shouldValidate: onSubmit (default)', async () => {
		const screen = await render(<Form />);
		const form = getForm(screen);

		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events
		await userEvent.type(form.title, 'example');
		await userEvent.clear(form.title);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events again
		await userEvent.type(form.description, 'hello world');
		await userEvent.clear(form.description);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		await userEvent.click(form.confirmed);
		await userEvent.click(form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		await userEvent.click(form.submitButton);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectErrorMessage(form.confirmed, 'Confirmation is required');

		// Test revalidate with input events
		await userEvent.type(form.title, 'example');
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectErrorMessage(form.confirmed, 'Confirmation is required');

		// Test revalidate with blur event
		await userEvent.click(document.body);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectErrorMessage(form.confirmed, 'Confirmation is required');

		// Test revalidate with input events again
		await userEvent.type(form.description, 'hello world');
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectErrorMessage(form.confirmed, 'Confirmation is required');

		// Test revalidate with blur event again
		await userEvent.click(document.body);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectErrorMessage(form.confirmed, 'Confirmation is required');

		await userEvent.click(form.confirmed);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectErrorMessage(form.confirmed, 'Confirmation is required');

		await userEvent.click(form.submitButton);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);
	});

	test('shouldValidate: onBlur', async () => {
		const screen = await render(<Form shouldValidate="onBlur" />);
		const form = getForm(screen);
		const shouldAssertCheckboxBlurError = server.browser !== 'webkit'; // WebKit may toggle checkboxes without focusing them, so no blur validation runs.

		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events
		await userEvent.type(form.title, 'example');
		await userEvent.clear(form.title);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectErrorMessage(form.title, 'Title is required');
		await expectNoErrorMessages(form.description, form.confirmed);

		// Test input events again
		await userEvent.type(form.description, 'hello world');
		await userEvent.clear(form.description);
		await expectNoErrorMessages(form.description, form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectNoErrorMessages(form.confirmed);

		// Test input events
		await userEvent.click(form.confirmed);
		await userEvent.click(form.confirmed);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await expectNoErrorMessages(form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');

		if (shouldAssertCheckboxBlurError) {
			await expectErrorMessage(form.confirmed, 'Confirmation is required');
		}

		// Test input events
		await userEvent.type(form.title, 'example');
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');

		if (shouldAssertCheckboxBlurError) {
			await expectErrorMessage(form.confirmed, 'Confirmation is required');
		}

		// Test revalidate with blur event
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title);
		await expectErrorMessage(form.description, 'Description is required');

		if (shouldAssertCheckboxBlurError) {
			await expectErrorMessage(form.confirmed, 'Confirmation is required');
		}

		// Test revalidate with input events again
		await userEvent.type(form.description, 'hello world');
		await expectNoErrorMessages(form.title);
		await expectErrorMessage(form.description, 'Description is required');

		if (shouldAssertCheckboxBlurError) {
			await expectErrorMessage(form.confirmed, 'Confirmation is required');
		}

		// Test revalidate with blur event again
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title, form.description);

		if (shouldAssertCheckboxBlurError) {
			await expectErrorMessage(form.confirmed, 'Confirmation is required');
		}

		// Test revalidate with input events again
		await userEvent.click(form.confirmed);
		await expectNoErrorMessages(form.title, form.description);

		if (shouldAssertCheckboxBlurError) {
			await expectErrorMessage(form.confirmed, 'Confirmation is required');
		}

		// Test revalidate with blur event again
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);
	});

	test('shouldValidate: onInput', async () => {
		const screen = await render(<Form shouldValidate="onInput" />);
		const form = getForm(screen);

		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events
		await userEvent.type(form.title, 'example');
		await userEvent.clear(form.title);
		await expectErrorMessage(form.title, 'Title is required');
		await expectNoErrorMessages(form.description, form.confirmed);

		// Test revlidate with input events
		await userEvent.type(form.title, 'example');
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events again
		await userEvent.type(form.description, 'hello world');
		await userEvent.clear(form.description);
		await expectNoErrorMessages(form.title, form.confirmed);
		await expectErrorMessage(form.description, 'Description is required');

		// Test revlidate with input events again
		await userEvent.type(form.description, 'hello world');
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events
		await userEvent.click(form.confirmed);
		await userEvent.click(form.confirmed);
		await expectNoErrorMessages(form.title, form.description);
		await expectErrorMessage(form.confirmed, 'Confirmation is required');

		// Test revalidate with input events
		await userEvent.click(form.confirmed);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);
	});

	test('shouldValidate: onBlur / shouldRevalidate: onInput', async () => {
		const screen = await render(
			<Form shouldValidate="onBlur" shouldRevalidate="onInput" />,
		);
		const form = getForm(screen);
		const shouldAssertCheckboxBlurError = server.browser !== 'webkit'; // WebKit may toggle checkboxes without focusing them, so no blur validation runs.

		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events
		await userEvent.type(form.title, 'example');
		await userEvent.clear(form.title);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectErrorMessage(form.title, 'Title is required');
		await expectNoErrorMessages(form.description, form.confirmed);

		// Test revalidate with input events
		await userEvent.type(form.title, 'example');
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events again
		await userEvent.type(form.description, 'hello world');
		await userEvent.clear(form.description);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title);
		await expectErrorMessage(form.description, 'Description is required');

		// Test revalidate with input events again
		await userEvent.type(form.description, 'hello world');
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test input events
		await userEvent.click(form.confirmed);
		await userEvent.click(form.confirmed);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);

		// Test blur event
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title, form.description);

		if (shouldAssertCheckboxBlurError) {
			await expectErrorMessage(form.confirmed, 'Confirmation is required');
		}

		// Test revalidate with input events
		await userEvent.click(form.confirmed);
		await expectNoErrorMessages(form.title, form.description, form.confirmed);
	});

	test('onBlur handler can skip validation with preventDefault', async () => {
		const screen = await render(
			<Form
				shouldValidate="onBlur"
				onBlur={(event) => {
					if (event.target.name === 'title') {
						event.preventDefault();
					}
				}}
			/>,
		);
		const form = getForm(screen);

		await userEvent.type(form.title, 'example');
		await userEvent.clear(form.title);
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title, form.description);

		await userEvent.type(form.description, 'hello world');
		await userEvent.clear(form.description);
		await userEvent.click(document.body);
		await expectNoErrorMessages(form.title);
		await expectErrorMessage(form.description, 'Description is required');
	});

	test('onInput handler can skip validation with preventDefault', async () => {
		const screen = await render(
			<Form
				shouldValidate="onInput"
				onInput={(event) => {
					if (event.target.name === 'title') {
						event.preventDefault();
					}
				}}
			/>,
		);
		const form = getForm(screen);

		await userEvent.type(form.title, 'example');
		await userEvent.clear(form.title);
		await expectNoErrorMessages(form.title, form.description);

		await userEvent.type(form.description, 'hello world');
		await userEvent.clear(form.description);
		await expectNoErrorMessages(form.title);
		await expectErrorMessage(form.description, 'Description is required');
	});

	test('onBlur and onInput handlers can stop propagation to ancestors', async () => {
		const parentBlur = vi.fn();
		const parentInput = vi.fn();
		const screen = await render(
			<div onBlur={parentBlur} onInput={parentInput}>
				<Form
					onBlur={(event) => event.stopPropagation()}
					onInput={(event) => event.stopPropagation()}
				/>
			</div>,
		);
		const form = getForm(screen);

		await userEvent.type(form.title, 'example');
		await userEvent.click(document.body);

		expect(parentInput).not.toHaveBeenCalled();
		expect(parentBlur).not.toHaveBeenCalled();
	});

	test('validate intent', async () => {
		const screen = await render(<Form />);
		const form = getForm(screen);

		await expectNoErrorMessages(form.title, form.description);

		await userEvent.click(form.validateDescriptionButton);
		await expectNoErrorMessages(form.title);
		await expectErrorMessage(form.description, 'Description is required');

		await userEvent.click(form.validateFormButton);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
	});

	test('leaves the validation to the server when onValidate returns undefined', async () => {
		const schema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate(value: unknown) {
					return { value: value as { title: string } };
				},
				types: {} as {
					input: { title: string };
					output: { title: string };
				},
			},
		} as const;
		const results: Array<string> = [];

		function ValidateForm(props: {
			withSchema: boolean;
			result: null | undefined;
		}) {
			const options = {
				onValidate() {
					return props.result;
				},
			};
			const { form, fields, intent } = props.withSchema
				? useForm(schema, options)
				: useForm(options);

			return (
				<div
					onSubmit={(event) => {
						// Record whether the submission would reach the server,
						// then stop it so the test page stays
						results.push(
							event.isDefaultPrevented()
								? 'validated locally'
								: 'sent to server',
						);
						event.preventDefault();
					}}
				>
					<form {...form.props}>
						<input
							aria-label="Title"
							name={fields.title.name}
							defaultValue="Example"
						/>
						<button type="button" onClick={() => intent.validate('title')}>
							Validate Title
						</button>
					</form>
				</div>
			);
		}

		for (const withSchema of [false, true]) {
			for (const result of [null, undefined]) {
				results.length = 0;

				const screen = await render(
					<ValidateForm withSchema={withSchema} result={result} />,
				);

				await userEvent.click(
					screen.getByRole('button', { name: 'Validate Title' }),
				);

				expect(results).toEqual([
					result === null ? 'validated locally' : 'sent to server',
				]);

				await screen.unmount();
			}
		}
	});

	test('reset intent', async () => {
		const screen = await render(<Form />);
		const form = getForm(screen);

		await expectNoErrorMessages(form.title, form.description);
		await expect
			.element(form.controlledHiddenInput)
			.toHaveValue('controlled-value');
		await expect
			.element(form.uncontrolledHiddenInput)
			.toHaveValue('uncontrolled-value');

		// Test reset form error
		await userEvent.click(form.submitButton);
		await expectErrorMessage(form.title, 'Title is required');
		await expectErrorMessage(form.description, 'Description is required');
		await userEvent.click(form.resetButton);
		await expectNoErrorMessages(form.title, form.description);

		// Test submit after reset should work
		await userEvent.type(form.title, 'example');
		await userEvent.type(form.description, 'hello world');
		await userEvent.click(form.submitButton);
		await expectNoErrorMessages(form.title, form.description);

		await userEvent.click(form.resetButton);
		await expect.element(form.title).toHaveValue('');
		await expect.element(form.description).toHaveValue('');
		await expectNoErrorMessages(form.title, form.description);
		await expect
			.element(form.controlledHiddenInput)
			.toHaveValue('controlled-value');
		await expect
			.element(form.uncontrolledHiddenInput)
			.toHaveValue('uncontrolled-value');

		// Test reset form with default values
		await screen.rerender(
			<Form
				defaultValue={{
					title: 'example',
					description: 'hello world',
					// We will test resetting tasks with the list intents
					tasks: [
						{ content: 'First Task', completed: false },
						{ content: 'Second Task', completed: true },
					],
				}}
			/>,
		);

		const task1 = getTaskFieldset(screen, 1);
		const task2 = getTaskFieldset(screen, 2);

		// Check that form is not reset yet when defaultValue changes
		await expect.element(form.title).toHaveValue('');
		await expect.element(form.description).toHaveValue('');

		// Reset to new default values
		await userEvent.click(form.resetButton);
		await expect.element(form.title).toHaveValue('example');
		await expect.element(form.description).toHaveValue('hello world');
		await expect.element(task1.content).toHaveValue('First Task');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).toHaveValue('Second Task');
		await expect.element(task2.completed).toBeChecked();

		await userEvent.type(form.title, 'New example');
		await userEvent.type(form.description, 'Foo bar baz');
		await userEvent.type(task1.content, 'Task 1');
		await userEvent.click(task1.completed);
		await userEvent.click(task2.removeButton);

		await userEvent.click(form.resetButton);
		await expect.element(form.title).toHaveValue('example');
		await expect.element(form.description).toHaveValue('hello world');
		await expect.element(task1.content).toHaveValue('First Task');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).toHaveValue('Second Task');
		await expect.element(task2.completed).toBeChecked();
		await expectNoErrorMessages(
			form.title,
			form.description,
			task1.content,
			task1.completed,
			task2.content,
			task2.completed,
		);

		// Test submit after reset should work
		await userEvent.click(form.submitButton);
		await expectNoErrorMessages(
			form.title,
			form.description,
			task1.content,
			task1.completed,
			task2.content,
			task2.completed,
		);
		await expect.element(form.title).toHaveValue('example');
		await expect.element(form.description).toHaveValue('hello world');
		await expect.element(task1.content).toHaveValue('First Task');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).toHaveValue('Second Task');
		await expect.element(task2.completed).toBeChecked();

		await userEvent.click(form.clearButton);
		await expect.element(form.title).toHaveValue('');
		await expect.element(form.description).toHaveValue('');
		await expect.element(task1.content).not.toBeInTheDocument();
		await expect.element(task1.completed).not.toBeInTheDocument();
		await expect.element(task2.content).not.toBeInTheDocument();
		await expect.element(task2.completed).not.toBeInTheDocument();

		// Verify unmanaged inputs are not affected by clear
		await expect
			.element(form.controlledHiddenInput)
			.toHaveValue('controlled-value');
		await expect
			.element(form.uncontrolledHiddenInput)
			.toHaveValue('uncontrolled-value');

		// Test reset to custom value
		await userEvent.click(form.resetToCustomValueButton);

		await expect.element(form.title).toHaveValue('Reset Title');
		await expect.element(form.description).toHaveValue('Reset Description');
		await expect.element(task1.content).toHaveValue('Reset Task 1');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).toHaveValue('Reset Task 2');
		await expect.element(task2.completed).toBeChecked();
		await expect.element(form.confirmed).toBeChecked();
		await expectNoErrorMessages(
			form.title,
			form.description,
			task1.content,
			task1.completed,
			task2.content,
			task2.completed,
		);

		// Verify unmanaged inputs are not affected by custom reset
		await expect
			.element(form.controlledHiddenInput)
			.toHaveValue('controlled-value');
		await expect
			.element(form.uncontrolledHiddenInput)
			.toHaveValue('uncontrolled-value');
	});

	test('update intent', async () => {
		const screen = await render(
			<Form
				defaultValue={{
					title: 'example',
					description: 'hello world',
					// We will test resetting tasks with the list intents
					tasks: [{ content: 'Default Task', completed: false }],
				}}
			/>,
		);
		const form = getForm(screen);
		const task1 = getTaskFieldset(screen, 1);
		const task2 = getTaskFieldset(screen, 2);

		await expect.element(form.title).toHaveValue('example');
		await expect.element(form.description).toHaveValue('hello world');
		await expect.element(task1.content).toHaveValue('Default Task');
		await expect.element(task1.completed).not.toBeChecked();

		await userEvent.click(form.updateDescriptionButton);
		await expect.element(form.title).toHaveValue('example');
		await expect.element(form.description).toHaveValue('');
		await expect.element(task1.content).toHaveValue('Default Task');
		await expect.element(task1.completed).not.toBeChecked();

		// Verify unmanaged inputs are not affected by update
		await expect
			.element(form.controlledHiddenInput)
			.toHaveValue('controlled-value');
		await expect
			.element(form.uncontrolledHiddenInput)
			.toHaveValue('uncontrolled-value');

		await userEvent.click(form.updateFormButton);
		await expect.element(form.title).toHaveValue('Foo');
		await expect.element(form.description).toHaveValue('Bar');
		await expect.element(task1.content).toHaveValue('Baz');
		await expect.element(task1.completed).toBeChecked();
		await expect.element(task2.content).toHaveValue('Qux');
		await expect.element(task2.completed).not.toBeChecked();

		// Verify unmanaged inputs are not affected by update with full form value
		await expect
			.element(form.controlledHiddenInput)
			.toHaveValue('controlled-value');
		await expect
			.element(form.uncontrolledHiddenInput)
			.toHaveValue('uncontrolled-value');
	});

	test('insert / reorder / remove intents', async () => {
		const screen = await render(
			<Form
				defaultValue={{
					title: 'example',
					description: 'hello world',
					// We will test resetting tasks with the list intents
					tasks: [{ content: 'Default Task', completed: false }],
				}}
			/>,
		);
		const form = getForm(screen);
		const task1 = getTaskFieldset(screen, 1);
		const task2 = getTaskFieldset(screen, 2);
		const task3 = getTaskFieldset(screen, 3);

		await expect.element(task1.content).toHaveValue('Default Task');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).not.toBeInTheDocument();
		await expect.element(task2.completed).not.toBeInTheDocument();
		await expect.element(task3.content).not.toBeInTheDocument();
		await expect.element(task3.completed).not.toBeInTheDocument();

		await userEvent.clear(task1.content);
		await userEvent.click(task1.completed);
		await userEvent.click(form.submitButton);
		await expectErrorMessage(task1.content, 'Task content is required');

		await userEvent.click(form.insertTaskButton);
		await expect.element(task1.content).toHaveValue('');
		await expect.element(task1.completed).toBeChecked();
		await expect.element(task2.content).toHaveValue('');
		await expect.element(task2.completed).not.toBeChecked();
		await expect.element(task3.content).not.toBeInTheDocument();
		await expect.element(task3.completed).not.toBeInTheDocument();
		await expectErrorMessage(task1.content, 'Task content is required');
		await expectNoErrorMessages(task2.content);

		await userEvent.type(task2.content, 'Old Task');
		await userEvent.click(form.insertUrgentTaskButton);
		await expect.element(task1.content).toHaveValue('Urgent Task');
		await expect.element(task1.completed).toBeChecked();
		await expect.element(task2.content).toHaveValue('');
		await expect.element(task2.completed).toBeChecked();
		await expect.element(task3.content).toHaveValue('Old Task');
		await expect.element(task3.completed).not.toBeChecked();
		await expectErrorMessage(task2.content, 'Task content is required');
		await expectNoErrorMessages(task1.content, task3.content);

		await userEvent.click(task2.moveToTopButton);
		await expect.element(task1.content).toHaveValue('');
		await expect.element(task1.completed).toBeChecked();
		await expect.element(task2.content).toHaveValue('Urgent Task');
		await expect.element(task2.completed).toBeChecked();
		await expect.element(task3.content).toHaveValue('Old Task');
		await expect.element(task3.completed).not.toBeChecked();
		await expectErrorMessage(task1.content, 'Task content is required');
		await expectNoErrorMessages(task2.content, task3.content);

		await userEvent.click(task2.removeButton);
		await expect.element(task1.content).toHaveValue('');
		await expect.element(task1.completed).toBeChecked();
		await expect.element(task2.content).toHaveValue('Old Task');
		await expect.element(task2.completed).not.toBeChecked();
		await expect.element(task3.content).not.toBeInTheDocument();
		await expect.element(task3.completed).not.toBeInTheDocument();
		await expectErrorMessage(task1.content, 'Task content is required');
		await expectNoErrorMessages(task2.content);
	});

	test('custom intent', async () => {
		const duplicateTask = defineIntent<
			(name: string, index: number) => void,
			{
				name: string;
				index: number;
			}
		>({
			parse(name, index) {
				if (typeof name !== 'string' || typeof index !== 'number') {
					throw new Error('Invalid duplicateTask arguments');
				}

				return { name, index };
			},
			resolve({ value, payload }) {
				const list = Array.from(getPathArray(value, payload.name));
				const item = list[payload.index];

				if (typeof item === 'undefined') {
					return value;
				}

				list.splice(payload.index + 1, 0, item);

				return updatePathValue(value, payload.name, list);
			},
			touch({ name, payload }) {
				return name === payload.name;
			},
			move({ name, payload }) {
				return updatePathIndex(name, payload.name, (currentIndex) =>
					currentIndex > payload.index ? currentIndex + 1 : currentIndex,
				);
			},
		});

		function CustomIntentForm() {
			const { form, fields, intent } = useForm({
				defaultValue: {
					tasks: [{ content: 'Task A' }, { content: 'Task B' }],
				},
				intents: {
					duplicateTask,
				},
				onValidate({ payload, error }) {
					if (Array.isArray(payload.tasks) && payload.tasks.length > 2) {
						error.fieldErrors.tasks = ['Too many tasks'];
					}

					return error;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});
			const taskFields = fields.tasks.getFieldList();

			return (
				<form {...form.props}>
					<div data-testid="tasks-error">
						{fields.tasks.errors?.join(', ') ?? 'n/a'}
					</div>
					{taskFields.map((task, index) => {
						const taskField = task.getFieldset();

						return (
							<div key={task.key}>
								<input
									name={taskField.content.name}
									defaultValue={taskField.content.defaultValue}
									aria-label={`Task #${index + 1} Content`}
								/>
								<input
									defaultValue={`Local ${index + 1}`}
									aria-label={`Task #${index + 1} Local`}
								/>
								<button
									type="button"
									onClick={() => intent.duplicateTask(fields.tasks.name, index)}
								>
									Duplicate Task #{index + 1}
								</button>
							</div>
						);
					})}
				</form>
			);
		}

		const screen = await render(<CustomIntentForm />);
		const localTask2 = screen.getByLabelText('Task #2 Local');

		await userEvent.type(localTask2, ' preserved');
		await userEvent.click(
			screen.getByRole('button', { name: 'Duplicate Task #1' }),
		);

		await expect
			.element(screen.getByTestId('tasks-error'))
			.toHaveTextContent('Too many tasks');
		await expect
			.element(screen.getByLabelText('Task #2 Content'))
			.toHaveValue('Task A');
		await expect
			.element(screen.getByLabelText('Task #3 Content'))
			.toHaveValue('Task B');
		await expect
			.element(screen.getByLabelText('Task #3 Local'))
			.toHaveValue('Local 2 preserved');
	});

	test('appends missing field names once in form order after submitted names', async () => {
		const names = defineCustomState<string[]>({
			initialize: () => [],
			handleIntent(_, { submission }) {
				return submission.fields;
			},
		});

		function SubmissionFields() {
			const { form } = useForm({
				customState: { names },
				onValidate({ error }) {
					return error;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});

			return (
				<form {...form.props}>
					<input type="checkbox" name="tags" value="one" />
					<input name="title" />
					<input type="checkbox" name="tags" value="two" />
					<input name="notes" disabled />
					<input name="category" />
					<button>Submit</button>
					<output>{form.customState.names.join(',')}</output>
				</form>
			);
		}

		const screen = await render(<SubmissionFields />);
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		await expect
			.poll(() => screen.getByRole('status').element().textContent)
			.toBe('title,category,tags,notes');
	});

	test('custom state', async () => {
		const submitCount = defineCustomState({
			initialize() {
				return 0;
			},
			handleIntent(count, ctx) {
				if (ctx.intent.type === 'submit') {
					return count + 1;
				}

				return count;
			},
		});
		const preservedCount = defineCustomState({
			initialize() {
				return 0;
			},
			reset: false,
			handleIntent(state, ctx) {
				return ctx.intent.type === 'submit' ? state + 1 : state;
			},
		});
		const resetHistory = defineCustomState({
			initialize(): string[] {
				return [];
			},
			reset(history, { result }) {
				return history.concat(result ? 'result' : 'lifecycle');
			},
		});

		function CustomStateForm({ formKey }: { formKey: string }) {
			const { form, fields, intent } = useForm({
				key: formKey,
				defaultValue: {
					title: 'Example',
				},
				customState: {
					submitCount,
					preservedCount,
					resetHistory,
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
					<input
						name={fields.title.name}
						defaultValue={fields.title.defaultValue}
						aria-label="Title"
					/>
					<div data-testid="submit-count">{form.customState.submitCount}</div>
					<div data-testid="preserved-count">
						{form.customState.preservedCount}
					</div>
					<div data-testid="reset-history">
						{form.customState.resetHistory.join(',')}
					</div>
					<button>Submit</button>
					<button type="button" onClick={() => intent.reset()}>
						Reset
					</button>
				</form>
			);
		}

		const screen = await render(<CustomStateForm formKey="first" />);

		await expect
			.element(screen.getByTestId('submit-count'))
			.toHaveTextContent('0');
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		await expect
			.element(screen.getByTestId('submit-count'))
			.toHaveTextContent('1');
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		await expect
			.element(screen.getByTestId('submit-count'))
			.toHaveTextContent('2');
		await expect
			.element(screen.getByTestId('preserved-count'))
			.toHaveTextContent('2');
		await userEvent.click(screen.getByRole('button', { name: 'Reset' }));
		await expect
			.element(screen.getByTestId('submit-count'))
			.toHaveTextContent('0');
		await expect
			.element(screen.getByTestId('preserved-count'))
			.toHaveTextContent('2');
		await expect
			.element(screen.getByTestId('reset-history'))
			.toHaveTextContent('result');

		await screen.rerender(<CustomStateForm formKey="second" />);
		await expect
			.element(screen.getByTestId('submit-count'))
			.toHaveTextContent('0');
		await expect
			.element(screen.getByTestId('preserved-count'))
			.toHaveTextContent('2');
		await expect
			.element(screen.getByTestId('reset-history'))
			.toHaveTextContent('result,lifecycle');
	});

	test('custom state reset callback receives server result', async () => {
		const handleResult = vi.fn((state: string) => state);
		const submissionStatus = defineCustomState({
			initialize() {
				return 'idle';
			},
			reset(_state, { result }) {
				return result?.error === null ? 'success' : 'idle';
			},
			handleResult,
		});

		function CustomStateForm({
			lastResult,
		}: {
			lastResult?: SubmissionResult<string[]>;
		}) {
			const { form } = useForm({
				lastResult,
				customState: {
					submissionStatus,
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
					<output>{form.customState.submissionStatus}</output>
				</form>
			);
		}

		const screen = await render(<CustomStateForm />);
		await expect.element(screen.getByText('idle')).toBeInTheDocument();

		const formData = new FormData();
		formData.set('title', 'Example');
		const result = report<string[]>(parseSubmission(formData), {
			reset: true,
			error: null,
		});

		await screen.rerender(<CustomStateForm lastResult={result} />);
		await expect.element(screen.getByText('success')).toBeInTheDocument();
		expect(handleResult).not.toHaveBeenCalled();
	});

	test('server report', async () => {
		const screen = await render(<Form />);
		const form = getForm(screen);
		const task1 = getTaskFieldset(screen, 1);
		const task2 = getTaskFieldset(screen, 2);

		await userEvent.type(form.title, 'invalid title');
		await userEvent.type(form.description, 'invalid description');
		await userEvent.click(form.confirmed);
		await userEvent.click(form.insertTaskButton);

		await expect.element(task1.content).toBeInTheDocument();
		await expect.element(task1.completed).toBeInTheDocument();

		// Trigger validation errors (values are present but invalid)
		await userEvent.click(form.submitButton);
		await expectErrorMessage(form.title, 'Title is invalid');
		await expectErrorMessage(form.description, 'Description is invalid');
		await expectErrorMessage(task1.content, 'Task content is required');

		// Verify form has invalid values with errors
		await expect.element(form.title).toHaveValue('invalid title');
		await expect.element(form.description).toHaveValue('invalid description');

		// Test 1: Basic reset (should clear to empty values AND ignore server errors)
		await screen.rerender(
			<Form
				lastResult={report(parseSubmission(form.getFormData()), {
					reset: true,
					error: {
						fieldErrors: {
							title: ['Server error for title'],
							description: ['Server error for description'],
						},
					},
				})}
			/>,
		);

		// Values should be cleared to empty
		await expect.element(form.title).toHaveValue('');
		await expect.element(form.description).toHaveValue('');
		await expect.element(form.confirmed).not.toBeChecked();
		// Tasks should be completely removed
		await expect.element(task1.content).not.toBeInTheDocument();
		await expect.element(task1.completed).not.toBeInTheDocument();
		// Server errors should be ignored (proves reset happened, not just form update)
		await expectNoErrorMessages(form.title, form.description);

		// Test 2: Reset with target value (should change invalid values to valid values AND clear errors)
		await userEvent.type(form.title, 'invalid old title');
		await userEvent.type(form.description, 'invalid old description');
		await userEvent.click(form.insertTaskButton);

		// Trigger validation errors (values present but invalid)
		await userEvent.click(form.submitButton);
		await expectErrorMessage(form.title, 'Title is invalid');
		await expectErrorMessage(form.description, 'Description is invalid');

		// Verify form has invalid values with errors
		await expect.element(form.title).toHaveValue('invalid old title');
		await expect
			.element(form.description)
			.toHaveValue('invalid old description');

		await screen.rerender(
			<Form
				lastResult={report(parseSubmission(form.getFormData()), {
					reset: true,
					targetValue: {
						title: 'Updated Title',
						category: 'work',
						description: 'Updated Description',
						confirmed: 'on',
						tasks: [
							{ content: 'Task 1', completed: false },
							{ content: 'Task 2', completed: 'on' },
						],
					},
					error: {
						fieldErrors: {
							title: ['Server error that should be ignored'],
							description: ['Another server error'],
						},
					},
				})}
			/>,
		);

		// Values should change from "invalid old" to "Updated" (proves values changed)
		await expect.element(form.title).toHaveValue('Updated Title');
		await expect.element(form.category).toHaveValue('work');
		await expect.element(form.description).toHaveValue('Updated Description');
		await expect.element(form.confirmed).toBeChecked();
		await expect.element(task1.content).toHaveValue('Task 1');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).toHaveValue('Task 2');
		await expect.element(task2.completed).toBeChecked();
		// Server errors should be ignored (proves reset happened with target value)
		await expectNoErrorMessages(form.title, form.description);

		// Test 3: target value without reset (should update values and clear errors via value change)
		await userEvent.clear(form.title);
		await userEvent.type(form.title, 'invalid user title');

		// Trigger validation error (value present but invalid)
		await userEvent.click(form.submitButton);
		await expectErrorMessage(form.title, 'Title is invalid');

		// Verify form has invalid title with error
		await expect.element(form.title).toHaveValue('invalid user title');
		await expect.element(form.description).toHaveValue('Updated Description');

		await screen.rerender(
			<Form
				lastResult={report(parseSubmission(form.getFormData()), {
					targetValue: {
						title: 'Server Processed Title',
						category: 'personal',
						description: 'Server Updated Description',
						tasks: [{ content: 'Server Task', completed: false }],
					},
				})}
			/>,
		);

		// Values should change from "invalid user" to "Server Processed" (proves values changed)
		await expect.element(form.title).toHaveValue('Server Processed Title');
		await expect.element(form.category).toHaveValue('personal');
		await expect
			.element(form.description)
			.toHaveValue('Server Updated Description');
		await expect.element(task1.content).toHaveValue('Server Task');
		await expect.element(task1.completed).not.toBeChecked();
		// Errors should be cleared because the form value changed (triggers revalidation, not reset)
		await expectNoErrorMessages(form.title);

		// Test 4: null target value without reset (breaking change - should clear without reset)
		await screen.rerender(
			<Form
				lastResult={report(parseSubmission(form.getFormData()), {
					targetValue: null,
				})}
			/>,
		);

		// Should clear form (null becomes {}) but NOT trigger a form reset
		await expect.element(form.title).toHaveValue('');
		await expect.element(form.description).toHaveValue('');
		await expect.element(form.confirmed).not.toBeChecked();
		// Tasks should be removed since target value is now {}
		await expect.element(task1.content).not.toBeInTheDocument();
		await expect.element(task1.completed).not.toBeInTheDocument();
	});

	test('server report with defaultValue', async () => {
		const defaultValue = {
			title: 'Initial Title',
			description: 'Initial Description',
			confirmed: 'on',
			tasks: [
				{ content: 'Initial Task 1', completed: false },
				{ content: 'Initial Task 2', completed: 'on' },
			],
		};
		const screen = await render(<Form defaultValue={defaultValue} />);
		const form = getForm(screen);
		const task1 = getTaskFieldset(screen, 1);
		const task2 = getTaskFieldset(screen, 2);

		// Verify initial defaultValue is rendered
		await expect.element(form.title).toHaveValue('Initial Title');
		await expect.element(form.description).toHaveValue('Initial Description');
		await expect.element(form.confirmed).toBeChecked();
		await expect.element(task1.content).toHaveValue('Initial Task 1');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).toHaveValue('Initial Task 2');
		await expect.element(task2.completed).toBeChecked();

		// User modifies the form with invalid values
		await userEvent.clear(form.title);
		await userEvent.type(form.title, 'invalid modified title');
		await userEvent.clear(form.description);
		await userEvent.type(form.description, 'invalid modified description');
		await userEvent.click(form.confirmed);

		// Trigger validation errors (values present but invalid)
		await userEvent.click(form.submitButton);
		await expectErrorMessage(form.title, 'Title is invalid');
		await expectErrorMessage(form.description, 'Description is invalid');

		// Verify form has invalid values with errors
		await expect.element(form.title).toHaveValue('invalid modified title');
		await expect
			.element(form.description)
			.toHaveValue('invalid modified description');

		// Test 1: Reset without target value should reset to defaultValue (and ignore server errors)
		await screen.rerender(
			<Form
				defaultValue={defaultValue}
				lastResult={report(parseSubmission(form.getFormData()), {
					reset: true,
					error: {
						fieldErrors: {
							title: ['Server error for title'],
							description: ['Server error for description'],
						},
					},
				})}
			/>,
		);

		// Should reset back to defaultValue (proves values changed from "invalid modified" to "Initial")
		await expect.element(form.title).toHaveValue('Initial Title');
		await expect.element(form.description).toHaveValue('Initial Description');
		await expect.element(form.confirmed).toBeChecked();
		await expect.element(task1.content).toHaveValue('Initial Task 1');
		await expect.element(task1.completed).not.toBeChecked();
		await expect.element(task2.content).toHaveValue('Initial Task 2');
		await expect.element(task2.completed).toBeChecked();
		// Server errors should be ignored (proves reset happened)
		await expectNoErrorMessages(form.title, form.description);

		// User modifies the form again with invalid values
		await userEvent.clear(form.title);
		await userEvent.type(form.title, 'invalid another title');
		await userEvent.clear(form.description);
		await userEvent.type(form.description, 'invalid another description');

		// Trigger validation errors again
		await userEvent.click(form.submitButton);
		await expectErrorMessage(form.title, 'Title is invalid');
		await expectErrorMessage(form.description, 'Description is invalid');

		// Verify form has invalid values with errors
		await expect.element(form.title).toHaveValue('invalid another title');
		await expect
			.element(form.description)
			.toHaveValue('invalid another description');

		// Test 2: Reset with target value should reset to target value (not defaultValue, ignore server errors)
		await screen.rerender(
			<Form
				defaultValue={defaultValue}
				lastResult={report(parseSubmission(form.getFormData()), {
					reset: true,
					targetValue: {
						title: 'Server Updated Title',
						description: 'Server Updated Description',
						confirmed: false,
						tasks: [{ content: 'Server Task', completed: 'on' }],
					},
					error: {
						fieldErrors: {
							title: ['Server error should be ignored'],
							description: ['Another server error'],
						},
					},
				})}
			/>,
		);

		// Should reset to target value, NOT to defaultValue (proves values changed to server values, not default)
		await expect.element(form.title).toHaveValue('Server Updated Title');
		await expect
			.element(form.description)
			.toHaveValue('Server Updated Description');
		await expect.element(form.confirmed).not.toBeChecked();
		await expect.element(task1.content).toHaveValue('Server Task');
		await expect.element(task1.completed).toBeChecked();
		await expect.element(task2.content).not.toBeInTheDocument();
		await expect.element(task2.completed).not.toBeInTheDocument();
		// Server errors should be ignored (proves reset happened with target value, not just form update)
		await expectNoErrorMessages(form.title, form.description);
	});

	describe('lastResult', () => {
		const props = {
			defaultValue: {
				title: 'Title',
				description: 'Description',
				tasks: [{ content: 'One' }, { content: 'Two' }],
			},
			onValidate: () => null,
		};
		const error = { fieldErrors: { title: ['Server error'] } };

		test.each([
			{ trigger: 'a reset intent' },
			{ trigger: 'a key that changes and changes back' },
		])('ignores a result after $trigger', async ({ trigger }) => {
			const onError = vi.fn();
			const screen = await render(
				<Form {...props} formKey="first" onError={onError} />,
			);
			const form = getForm(screen);
			await userEvent.click(form.submitButton);
			const lastResult = report(parseSubmission(form.getFormData()), {
				error,
				targetValue: { title: 'Server title' },
			});
			if (trigger === 'a reset intent') {
				await userEvent.click(form.resetButton);
			} else {
				await screen.rerender(
					<Form {...props} formKey="second" onError={onError} />,
				);
				await screen.rerender(
					<Form {...props} formKey="first" onError={onError} />,
				);
			}
			await screen.rerender(
				<Form
					{...props}
					formKey="first"
					onError={onError}
					lastResult={lastResult}
				/>,
			);
			await expect.element(form.title).toHaveValue('Title');
			expect(onError).not.toHaveBeenCalled();
		});

		test('ignores a result after an edit even if it is reverted', async () => {
			const screen = await render(<Form {...props} />);
			const form = getForm(screen);
			await userEvent.click(form.submitButton);
			const lastResult = report(parseSubmission(form.getFormData()), { error });
			await userEvent.fill(form.title, 'Edited title');
			await userEvent.fill(form.title, 'Title');
			await screen.rerender(<Form {...props} lastResult={lastResult} />);
			await expectNoErrorMessages(form.title);
		});

		test('applies a server validation result after an edit', async () => {
			const schema = {
				'~standard': {
					version: 1,
					vendor: 'test',
					validate(value: unknown) {
						return { value: value as { title: string } };
					},
					types: {} as {
						input: { title: string };
						output: { title: string };
					},
				},
			} as const;
			function ServerValidatedForm(props: {
				lastResult?: SubmissionResult<string[]>;
			}) {
				const { form, fields, intent } = useForm(schema, {
					lastResult: props.lastResult,
					defaultValue: { title: 'Title' },
					onValidate({ intent }) {
						// Fall back to server validation for validate intents
						return intent?.type === 'validate' ? undefined : null;
					},
					onSubmit(event) {
						event.preventDefault();
					},
				});
				return (
					// Stands in for the framework that sends the request to the server
					<div onSubmit={(event) => event.preventDefault()}>
						<form {...form.props}>
							<input
								aria-label="Title"
								name={fields.title.name}
								defaultValue={fields.title.defaultValue}
							/>
							<div data-testid="title-error">
								{fields.title.errors?.join(', ') ?? 'n/a'}
							</div>
							<button>Submit</button>
							<button type="button" onClick={() => intent.validate('title')}>
								Validate
							</button>
						</form>
					</div>
				);
			}
			const screen = await render(<ServerValidatedForm />);
			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			await userEvent.fill(
				screen.getByRole('textbox', { name: 'Title' }),
				'Edited title',
			);
			await userEvent.click(screen.getByRole('button', { name: 'Validate' }));
			const formData = new FormData();
			formData.set('title', 'Edited title');
			await screen.rerender(
				<ServerValidatedForm
					lastResult={report(parseSubmission(formData), { error })}
				/>,
			);
			await expect
				.element(screen.getByTestId('title-error'))
				.toHaveTextContent('Server error');
		});

		test('applies a result from a submission the form did not handle', async () => {
			const screen = await render(<Form {...props} />);
			const form = getForm(screen);
			await userEvent.click(form.submitButton);
			await screen.rerender(
				<Form
					{...props}
					lastResult={report(parseSubmission(form.getFormData()), {})}
				/>,
			);
			await userEvent.fill(form.title, 'Edited title');
			// e.g. an autosave submitted with `useSubmit()`, which skips `onSubmit`
			await screen.rerender(
				<Form
					{...props}
					lastResult={report(parseSubmission(form.getFormData()), { error })}
				/>,
			);
			await expectErrorMessage(form.title, 'Server error');
		});
	});

	describe('a transition that an urgent update interrupts', () => {
		let interrupt: (() => void) | null = null;

		// Slows the transition down so React yields partway through it. The
		// first one then clicks "Bump", an urgent update outside the form, so
		// React throws away the transition's render and redoes it later.
		function Slow() {
			const start = performance.now();

			if (interrupt) {
				// Runs once React yields this render
				queueMicrotask(interrupt);
				interrupt = null;
			}

			while (performance.now() - start < 20) {
				// Burn time so React yields before committing the transition
			}

			return null;
		}

		function Bump() {
			const [count, setCount] = useState(0);

			return (
				<button type="button" onClick={() => setCount(count + 1)}>
					Bump {count}
				</button>
			);
		}

		// `beforeBump` runs at the same moment, e.g. to type into the form
		function interruptNextTransition(
			screen: RenderResult,
			beforeBump?: () => void,
		) {
			const bump = screen.getByRole('button', { name: /Bump/ }).element();

			if (!(bump instanceof HTMLElement)) {
				throw new Error('Bump button not found');
			}

			interrupt = () => {
				beforeBump?.();
				bump.click();
			};
		}

		test.each([
			{
				title: 'keeps the new `lastResult`',
				edit: 'never',
				errors: 'server error',
			},
			{
				title: 'still ignores an outdated `lastResult`',
				edit: 'before',
				errors: 'none',
			},
			{
				title:
					'ignores the new `lastResult` if the form changes before React redoes the render',
				edit: 'during',
				errors: 'none',
			},
		])('$title', async ({ edit, errors }) => {
			let setResult: (result: SubmissionResult<string[]>) => void = () => {};

			function ResultForm(props: {
				lastResult: SubmissionResult<string[]> | null;
			}) {
				const { form, fields } = useForm<{ name: string }>({
					lastResult: props.lastResult,
					onValidate: () => undefined,
					onSubmit(event) {
						event.preventDefault();
					},
				});

				return (
					<form {...form.props}>
						<input
							aria-label="Name"
							name={fields.name.name}
							defaultValue="Alice"
						/>
						<output>{fields.name.errors?.join(', ') ?? 'none'}</output>
						<button>Submit</button>
					</form>
				);
			}

			function Page() {
				const [result, setState] = useState<SubmissionResult<string[]> | null>(
					null,
				);

				setResult = (next) => startTransition(() => setState(next));

				return (
					<>
						<Bump />
						<ResultForm lastResult={result} />
						{result ? <p>Result received</p> : null}
						{result
							? Array.from({ length: 15 }, (_, index) => <Slow key={index} />)
							: null}
					</>
				);
			}

			const screen = await render(<Page />);
			const formElement = screen.container.querySelector('form')!;

			await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
			const result = report(parseSubmission(new FormData(formElement)), {
				error: { fieldErrors: { name: ['server error'] } },
			});
			const input = screen.container.querySelector('input')!;

			if (edit === 'before') {
				await userEvent.fill(input, 'Bob');
			}
			interruptNextTransition(screen, () => {
				if (edit === 'during') {
					// The user types while React is busy with the transition
					input.value = 'Bob';
					input.dispatchEvent(new Event('input', { bubbles: true }));
				}
			});
			setResult(result);

			await expect.element(screen.getByText('Result received')).toBeVisible();
			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent(errors);
		});

		test('keeps the new `key`', async () => {
			let setRecord: (record: { id: string; name: string }) => void = () => {};

			function RecordForm(props: { record: { id: string; name: string } }) {
				const { form, fields } = useForm<{ name: string }>({
					key: props.record.id,
					defaultValue: { name: props.record.name },
					onValidate: () => null,
				});

				return (
					<form {...form.props}>
						<input
							aria-label="Name"
							name={fields.name.name}
							defaultValue={fields.name.defaultValue}
						/>
						<output>{fields.name.defaultValue}</output>
					</form>
				);
			}

			function Page() {
				const [record, setState] = useState({ id: 'alice', name: 'Alice' });

				setRecord = (next) => startTransition(() => setState(next));

				return (
					<>
						<Bump />
						<RecordForm record={record} />
						{record.id !== 'alice'
							? Array.from({ length: 15 }, (_, index) => <Slow key={index} />)
							: null}
					</>
				);
			}

			const screen = await render(<Page />);

			interruptNextTransition(screen);
			setRecord({ id: 'bob', name: 'Bob' });

			await expect.element(screen.getByRole('status')).toHaveTextContent('Bob');
			await expect
				.element(screen.getByRole('textbox', { name: 'Name' }))
				.toHaveValue('Bob');
		});
	});

	describe('batched intents', () => {
		test('multiple updates', async () => {
			const screen = await render(<Form />);
			const form = getForm(screen);
			const task1 = getTaskFieldset(screen, 1);
			const task2 = getTaskFieldset(screen, 2);

			await userEvent.click(form.multipleUpdatesButton);

			await expect.element(form.title).toHaveValue('Form Update Title');
			await expect
				.element(form.description)
				.toHaveValue('Separate Description Update');
			await expect.element(task1.content).toHaveValue('Separate Task Update');
			await expect.element(task1.completed).toBeChecked();
			await expect.element(task2.content).toHaveValue('Form Task 2');
			await expect.element(task2.completed).not.toBeChecked();
		});

		test('reset then validate', async () => {
			const screen = await render(<Form />);
			const form = getForm(screen);
			const task1 = getTaskFieldset(screen, 1);

			// Update the form to have different values
			await userEvent.type(form.title, 'Foo');
			await userEvent.type(form.description, 'Bar');
			await userEvent.click(form.insertTaskButton);
			await expect.element(task1.content).toBeInTheDocument();
			await expect.element(task1.completed).toBeInTheDocument();

			// Reset then validate
			await userEvent.click(form.resetThenValidateButton);

			await expect.element(form.title).toHaveValue('');
			await expect.element(form.description).toHaveValue('');
			await expect.element(task1.content).not.toBeInTheDocument();
			await expect.element(task1.completed).not.toBeInTheDocument();
			await expectErrorMessage(form.title, 'Title is required');
			await expectErrorMessage(form.description, 'Description is required');

			await screen.rerender(
				<Form
					key="rerender-with-default-value"
					defaultValue={{
						title: 'Foo',
						description: '',
						tasks: [{ content: '', completed: true }],
					}}
				/>,
			);

			await userEvent.clear(form.title);
			await userEvent.type(form.description, 'Bar');
			await userEvent.type(task1.content, 'Task 1');

			// Reset then validate again
			await userEvent.click(form.resetThenValidateButton);

			await expectNoErrorMessages(form.title);
			await expectErrorMessage(form.description, 'Description is required');
		});

		test('insert and remove then reorder', async () => {
			const screen = await render(
				<Form
					defaultValue={{
						tasks: [
							{ content: 'Task 1', completed: false },
							{ content: 'Task 2', completed: true },
						],
					}}
				/>,
			);
			const form = getForm(screen);
			const task1 = getTaskFieldset(screen, 1);
			const task2 = getTaskFieldset(screen, 2);
			const task3 = getTaskFieldset(screen, 3);

			await expect.element(task1.content).toHaveValue('Task 1');
			await expect.element(task2.content).toHaveValue('Task 2');

			// Insert, remove, and reorder in a single batch
			await userEvent.click(form.insertRemoveReorderButton);

			// After insert at 0, remove at 1, reorder 0 to 1:
			// Initial: ["Task 1", "Task 2"]
			// After insert at 0: ["", "Task 1", "Task 2"]
			// After remove at 1: ["", "Task 2"]
			// After reorder 0 to 1: ["Task 2", ""]
			await expect.element(task1.content).toHaveValue('Task 2');
			await expect.element(task2.content).toHaveValue('');
			await expect.element(task3.content).not.toBeInTheDocument();
		});
	});

	test('default value serialization', async () => {
		const date = new Date('2026-01-01T12:34:56.789Z');

		function DateForm() {
			const { form, fields } = useForm<{
				date: Date;
			}>({
				defaultValue: {
					date,
				},
				onValidate() {
					return { error: null };
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});

			return (
				<form {...form.props}>
					<input
						type="datetime-local"
						name={fields.date.name}
						defaultValue={fields.date.defaultValue}
						aria-label="Date"
					/>
				</form>
			);
		}

		const screen = await render(<DateForm />);
		const input = screen.getByLabelText('Date');

		await expect.element(input).toHaveValue('2026-01-01T12:34:56.789');

		const formElement = screen.container.querySelector('form');

		if (!formElement) {
			throw new Error('Form element not found');
		}

		const formData = new FormData(formElement);

		expect(formData.get('date')).toBe('2026-01-01T12:34:56.789');
		expect(isDirty(formData, { defaultValue: { date } })).toBe(false);
	});

	test('clears a previous schema-backed client error with null', async () => {
		const schema = {
			'~standard': {
				version: 1,
				vendor: 'test',
				validate(value: unknown) {
					return { value: value as { title: string } };
				},
				types: {} as {
					input: { title: string };
					output: { title: string };
				},
			},
		} as const;

		function SchemaForm() {
			const { form, fields } = useForm(schema, {
				defaultValue: { title: 'invalid' },
				onValidate({ payload }) {
					if (payload.title === 'invalid') {
						return {
							formErrors: null,
							fieldErrors: { title: ['Title is invalid'] },
						};
					}

					return null;
				},
				onSubmit(event) {
					event.preventDefault();
				},
			});

			return (
				<form {...form.props}>
					<input
						aria-label="Title"
						name={fields.title.name}
						defaultValue={fields.title.defaultValue}
					/>
					<div data-testid="title-error">
						{fields.title.errors?.join(', ') ?? 'n/a'}
					</div>
					<button>Submit</button>
				</form>
			);
		}

		const screen = await render(<SchemaForm />);
		const title = screen.getByRole('textbox', { name: 'Title' });
		const error = screen.getByTestId('title-error');

		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		await expect.element(error).toHaveTextContent('Title is invalid');

		await userEvent.clear(title);
		await userEvent.type(title, 'valid');
		// Submit with Enter because Firefox on a busy CI runner sometimes drops the
		// mousedown of a click, so the form is never submitted.
		await userEvent.keyboard('{Enter}');
		await expect.element(error).toHaveTextContent('n/a');
	});

	describe('async validation', () => {
		test('submits an intent again after an async validation passes', async () => {
			// Each validation waits here until the test settles it
			const pendingValidations: Array<() => void> = [];
			const validatedIntents: Array<FormDataEntryValue | null> = [];
			const submittedIntents: Array<FormDataEntryValue | null> = [];

			function AsyncForm() {
				const { form, fields, intent } = useForm({
					defaultValue: { title: 'Example' },
					onValidate({ formData }) {
						validatedIntents.push(formData.get(form.intentName));

						return new Promise<null>((resolve) => {
							pendingValidations.push(() => resolve(null));
						});
					},
					onSubmit(event, { formData }) {
						event.preventDefault();
						submittedIntents.push(formData.get(form.intentName));
					},
				});

				return (
					<form {...form.props}>
						<input
							aria-label="Title"
							name={fields.title.name}
							defaultValue={fields.title.defaultValue}
						/>
						<button type="button" onClick={() => intent.submit('publish')}>
							Publish
						</button>
					</form>
				);
			}

			const screen = await render(<AsyncForm />);

			await userEvent.click(screen.getByRole('button', { name: 'Publish' }));
			await expect.poll(() => pendingValidations.length).toBe(1);
			expect(submittedIntents).toEqual([]);

			pendingValidations[0]?.();
			await expect.poll(() => submittedIntents.length).toBe(1);
			expect(validatedIntents).toHaveLength(1);
			expect(submittedIntents).toEqual(validatedIntents);
			expect(submittedIntents[0]).not.toBeNull();
		});

		test('default behavior', async () => {
			// Each async validation waits here until the test settles it, so the
			// test decides when each result arrives instead of relying on timing
			const pendingValidations: Array<() => void> = [];
			const screen = await render(
				<Form
					shouldRevalidate="onInput"
					onValidate={({ payload }) => {
						const result = validateForm(payload);

						// Validate whether title is unique only if it has no errors
						if (!result.error.fieldErrors.title) {
							return new Promise((resolve) => {
								pendingValidations.push(() => {
									if (result.value.title !== 'example') {
										result.error.fieldErrors.title = ['Title is already taken'];
									}

									resolve(result);
								});
							});
						}

						return result;
					}}
				/>,
			);

			const form = getForm(screen);

			await expectNoErrorMessages(form.title);

			await userEvent.click(form.submitButton);
			await expectErrorMessage(form.title, 'Title is required');

			await userEvent.type(form.title, 'exampl');
			// One validation for each character typed
			await expect.poll(() => pendingValidations.length).toBe(6);
			// Still waiting for async validation to complete
			await expectErrorMessage(form.title, 'Title is required');

			// Settle only the validation of the latest input
			pendingValidations.pop()?.();
			await expectErrorMessage(form.title, 'Title is already taken');

			await userEvent.type(form.title, 'e');
			// The 5 earlier validations are still pending, plus the one for "example"
			await expect.poll(() => pendingValidations.length).toBe(6);
			await expectErrorMessage(form.title, 'Title is already taken');

			// Settle the latest validation first, then the earlier ones. Their results
			// must be ignored, or "Title is already taken" would show up again
			for (const settle of pendingValidations.reverse()) {
				settle();
			}
			await expectNoErrorMessages(form.title);
		});

		test('waits for the pending result of a staged validation before submitting', async () => {
			// Each check waits here until the test settles it with whether the username is taken
			const pendingChecks: Array<(taken: boolean) => void> = [];
			let submitCount = 0;

			function StagedForm() {
				const { form, fields } = useForm({
					defaultValue: { username: 'alice' },
					onValidate({ error }) {
						return {
							result: error,
							pending: new Promise<FormError<string[]>>((resolve) => {
								pendingChecks.push((taken) => {
									resolve(
										taken
											? {
													formErrors: null,
													fieldErrors: { username: ['Username is taken'] },
												}
											: error,
									);
								});
							}),
						};
					},
					onSubmit(event) {
						event.preventDefault();
						submitCount++;
					},
				});

				return (
					<form {...form.props}>
						<input
							aria-label="Username"
							name={fields.username.name}
							defaultValue={fields.username.defaultValue}
						/>
						<div data-testid="username-error">
							{fields.username.errors?.join(', ') ?? 'n/a'}
						</div>
						<button>Save</button>
					</form>
				);
			}

			const screen = await render(<StagedForm />);
			const save = screen.getByRole('button', { name: 'Save' });
			const error = screen.getByTestId('username-error');

			// The immediate result has no errors, but the check is still pending
			await userEvent.click(save);
			await expect.poll(() => pendingChecks.length).toBe(1);
			expect(submitCount).toBe(0);

			pendingChecks[0]?.(true);
			await expect.element(error).toHaveTextContent('Username is taken');
			expect(submitCount).toBe(0);

			await userEvent.click(save);
			await expect.poll(() => pendingChecks.length).toBe(2);
			expect(submitCount).toBe(0);

			// The form is submitted once, after the check passes
			pendingChecks[1]?.(false);
			await expect.poll(() => submitCount).toBe(1);
			await expect.element(error).toHaveTextContent('n/a');
			expect(pendingChecks).toHaveLength(2);
		});
	});
});

describe('submit handlers that throw', () => {
	let handleSubmit: FormEventHandler<HTMLFormElement> | undefined;

	const fields = (
		<>
			<input name="answers[0]" defaultValue="yes" />
			<input name="answers[2]" defaultValue="no" />
		</>
	);

	function FutureForm() {
		const { form } = useFormDefault({
			onValidate() {
				return { error: null };
			},
		});

		handleSubmit = form.props.onSubmit;

		return <form {...form.props}>{fields}</form>;
	}

	function StableForm() {
		const [form] = useLegacyForm({
			onValidate({ formData }) {
				return parse(formData, { resolve: (value) => ({ value }) });
			},
		});

		handleSubmit = form.onSubmit;

		return (
			<form id={form.id} onSubmit={form.onSubmit} noValidate>
				{fields}
			</form>
		);
	}

	test.each([
		['future', FutureForm],
		['stable', StableForm],
	])('%s export stops the native submission', async (_, Form) => {
		const screen = await render(<Form />);
		const formElement = screen.container.querySelector('form')!;
		let defaultPrevented = false;
		const event = {
			type: 'submit',
			target: formElement,
			currentTarget: formElement,
			nativeEvent: { target: formElement, submitter: null },
			preventDefault() {
				defaultPrevented = true;
			},
			isDefaultPrevented: () => defaultPrevented,
		} as unknown as FormEvent<HTMLFormElement>;

		expect(() => handleSubmit?.(event)).toThrowError('"answers[1]" is missing');
		expect(defaultPrevented).toBe(true);
	});
});

describe('subscription', () => {
	// An input event can land between the render of the component calling
	// `useForm` and the render of its children during a transition render
	test.each([
		['on the first transition render', false],
		['after an input event without changes', true],
	])(
		'keeps fields subscribed when the store changes mid-render %s',
		async (_, inputFirst) => {
			let shouldInput = false;
			let rerender = () => {};

			function input(value: string) {
				const element = document.querySelector('input')!;
				element.value = value;
				element.dispatchEvent(new Event('input', { bubbles: true }));
			}

			function InputBetweenRenders() {
				if (shouldInput) {
					shouldInput = false;
					input('3');
				}

				return null;
			}

			function Errors({ errors }: { errors: () => string[] | undefined }) {
				return <output>{errors() ?? 'none'}</output>;
			}

			function Form() {
				const [count, setCount] = useState(0);
				const [form, fields] = useLegacyForm<{ name: string }>({
					onValidate({ formData }) {
						return parse(formData, {
							resolve: () => ({ error: { name: ['invalid'] } }),
						});
					},
				});

				rerender = () => startTransition(() => setCount((value) => value + 1));

				return (
					<form
						id={form.id}
						onSubmit={form.onSubmit}
						data-count={count}
						noValidate
					>
						<input name="name" defaultValue="1" />
						<InputBetweenRenders />
						<Errors errors={() => fields.name.errors} />
						<button>Submit</button>
					</form>
				);
			}

			const screen = await render(<Form />);
			const form = screen.container.querySelector('form')!;

			if (inputFirst) {
				input('2');
				rerender();
				await expect.poll(() => form.dataset.count).toBe('1');
				input('2');
			}

			const count = Number(form.dataset.count);
			shouldInput = true;
			rerender();
			await expect.poll(() => form.dataset.count).toBe(`${count + 1}`);
			await userEvent.click(screen.getByRole('button'));

			await expect
				.element(screen.getByRole('status'))
				.toHaveTextContent('invalid');
		},
	);
});

describe('stable export focus management', () => {
	test('does not focus an input without a name on a form error', async () => {
		function Form() {
			const [form] = useLegacyForm({
				onValidate({ formData }) {
					return parse(formData, {
						resolve: () => ({ error: { '': ['Form error'] } }),
					});
				},
			});

			return (
				<form id={form.id} onSubmit={form.onSubmit} noValidate>
					<input aria-label="Search" />
					<input aria-label="Title" name="title" />
					<button>Submit</button>
					<p>{form.errors}</p>
				</form>
			);
		}

		const screen = await render(<Form />);
		const button = screen.getByRole('button', { name: 'Submit' });

		await userEvent.click(button);

		await expect.element(screen.getByText('Form error')).toBeVisible();
		// WebKit on macOS does not focus a button on click, so check the
		// unnamed input instead of the button.
		await expect
			.element(screen.getByRole('textbox', { name: 'Search' }))
			.not.toHaveFocus();
	});
});
