import { describe, expect, test } from 'vitest';
import { DEFAULT_INTENT_NAME } from '../../conform-dom/future/base';
import { useForm as useFormDefault, configureForms } from '../future';
import { createResult, serverRenderHook } from './helpers';
import { serializeIntent } from '../../conform-dom/future/intent';

const configured = configureForms();

const testCases: Array<{ name: string; useForm: typeof useFormDefault }> = [
	{ name: 'default', useForm: useFormDefault },
	{ name: 'configureForms', useForm: configured.useForm },
];

describe.each(testCases)('future export: useForm - $name', ({ useForm }) => {
	test('default state', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; description: string }, string[]>({
				lastResult: null,
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toBe(undefined);
		expect(fields.title.defaultValue).toBe('');
		expect(fields.title.errors).toBe(undefined);
		expect(fields.description.defaultValue).toBe('');
		expect(fields.description.errors).toBe(undefined);

		// Test if the form state is stable
		const secondUseFormResult = serverRenderHook(() =>
			useForm<{ title: string; description: string }, string[]>({
				lastResult: null,
				onValidate: () => undefined,
			}),
		);

		expect(form.context.state).toEqual(secondUseFormResult.form.context.state);
	});

	test("leaves out fields it can't parse from a URLSearchParams default value", () => {
		const { fields } = serverRenderHook(() =>
			useForm<{ title: string; tags: string[] }, string[]>({
				lastResult: null,
				defaultValue: new URLSearchParams('title=Hello&tags[2]=x&a[=y'),
				onValidate: () => undefined,
			}),
		);

		expect(fields.title.defaultValue).toBe('Hello');
		expect(fields.tags.getFieldList()).toHaveLength(0);
	});

	test('renders a list from a URLSearchParams default value that is not a list as empty', () => {
		for (const search of ['tags=x', 'tags.name=x']) {
			const { fields } = serverRenderHook(() =>
				useForm<{ tags: string[] }, string[]>({
					lastResult: null,
					defaultValue: new URLSearchParams(search),
					onValidate: () => undefined,
				}),
			);

			expect(fields.tags.getFieldList()).toHaveLength(0);
		}
	});

	test('renders a list from a URLSearchParams default value without a key set on the list', () => {
		const { fields } = serverRenderHook(() =>
			useForm<{ tags: string[] }, string[]>({
				lastResult: null,
				defaultValue: new URLSearchParams('tags[0]=x&tags.map=y'),
				onValidate: () => undefined,
			}),
		);
		const list = fields.tags.getFieldList();

		expect(list).toHaveLength(1);
		expect(list[0]?.defaultValue).toBe('x');
	});

	test('default value', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm({
				lastResult: null,
				defaultValue: { title: 'Example', description: 'Hello World' },
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toBe(undefined);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toBe(undefined);
		expect(fields.description.defaultValue).toBe('Hello World');
		expect(fields.description.errors).toBe(undefined);
	});

	test('default value from URLSearchParams', () => {
		const searchParams = new URLSearchParams([
			['owner', '1'],
			['owner', '2'],
			['tasks[0].content', 'First task'],
			['tasks[1].content', 'Second task'],
		]);
		const { form } = serverRenderHook(() =>
			useForm<
				{
					owner: string[];
					tasks: Array<{ content: string }>;
				},
				string[]
			>({
				lastResult: null,
				defaultValue: searchParams,
				onValidate: () => undefined,
			}),
		);

		expect(form.defaultValue).toEqual({
			owner: ['1', '2'],
			tasks: [{ content: 'First task' }, { content: 'Second task' }],
		});
	});

	test('initialize with last submission result', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; description: string }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						['description', 'Hello World'],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								description: ['Description error'],
							},
						},
					},
				),
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toEqual(['Form error']);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toEqual(['Title error']);
		expect(fields.description.defaultValue).toBe('Hello World');
		expect(fields.description.errors).toEqual(['Description error']);
	});

	test('initialize with submit intent', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						[DEFAULT_INTENT_NAME, 'delete'],
					],
					{
						error: {
							formErrors: ['Confirm deletion'],
						},
					},
				),
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toEqual(['Confirm deletion']);
		expect(fields.title.defaultValue).toBe('Example');
	});

	test('initialize with validate intent', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; description: string }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						['description', 'Hello World'],
						[
							DEFAULT_INTENT_NAME,
							serializeIntent({ type: 'validate', args: ['title'] }),
						],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								description: ['Description error'],
							},
						},
					},
				),
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toEqual(['Form error']);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toEqual(['Title error']);
		expect(fields.description.defaultValue).toBe('Hello World');
		expect(fields.description.errors).toBe(undefined);
	});

	test('initialize with update result', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; description: string }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						['description', 'Hello World'],
						[
							DEFAULT_INTENT_NAME,
							serializeIntent({
								type: 'update',
								args: [
									{
										name: 'description',
										value: 'Updated description',
									},
								],
							}),
						],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								description: ['Description error'],
							},
						},
					},
				),
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toEqual(['Form error']);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toBe(undefined);
		expect(fields.description.defaultValue).toBe('Updated description');
		expect(fields.description.errors).toEqual(['Description error']);
	});

	test('initialize with reset intent', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; description: string }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						['description', 'Hello World'],
						[DEFAULT_INTENT_NAME, serializeIntent({ type: 'reset', args: [] })],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								description: ['Description error'],
							},
						},
					},
				),
				defaultValue: {
					title: 'Default Title',
				},
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toBe(undefined);
		expect(fields.title.defaultValue).toBe('Default Title');
		expect(fields.title.errors).toBe(undefined);
		expect(fields.description.defaultValue).toBe('');
		expect(fields.description.errors).toBe(undefined);
	});

	test('initialize with submit intent', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; description: string }, string>({
				lastResult: createResult(
					[
						['title', 'Example'],
						['description', 'Hello World'],
						[
							DEFAULT_INTENT_NAME,
							serializeIntent({ type: 'submit', args: [] }),
						],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								description: ['Description error'],
							},
						},
					},
				),
				onValidate: () => undefined,
			}),
		);

		expect(form.errors).toEqual(['Form error']);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toEqual(['Title error']);
		expect(fields.description.defaultValue).toBe('Hello World');
		expect(fields.description.errors).toEqual(['Description error']);
	});

	test('initialize with insert intent', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; notes: string[] }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						[
							DEFAULT_INTENT_NAME,
							serializeIntent({
								type: 'insert',
								args: [
									{
										name: 'notes',
										defaultValue: 'Foo',
									},
								],
							}),
						],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								notes: ['Notes error'],
								'notes[0]': ['First note error'],
							},
						},
					},
				),
				defaultValue: {
					title: 'Default Title',
				},
				onValidate: () => undefined,
			}),
		);
		const notes = fields.notes.getFieldList();

		expect(form.errors).toEqual(['Form error']);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toBe(undefined);
		expect(fields.notes.defaultValue).toBe('');
		expect(fields.notes.defaultOptions).toEqual(['Foo']);
		expect(fields.notes.errors).toEqual(['Notes error']);
		expect(notes[0]?.defaultValue).toBe('Foo');
		expect(notes[0]?.errors).toBe(undefined);
	});

	test('initialize with reorder intent', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; notes: string[] }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						['notes[0]', 'First note'],
						['notes[1]', 'Second note'],
						['notes[2]', 'Third note'],
						[
							DEFAULT_INTENT_NAME,
							serializeIntent({
								type: 'reorder',
								args: [
									{
										name: 'notes',
										from: 1,
										to: 0,
									},
								],
							}),
						],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								notes: ['Notes error'],
								'notes[0]': ['First note error'],
								'notes[1]': ['Second note error'],
								'notes[2]': ['Third note error'],
							},
						},
					},
				),
				onValidate: () => undefined,
			}),
		);
		const notes = fields.notes.getFieldList();

		expect(form.errors).toEqual(['Form error']);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toBe(undefined);
		expect(fields.notes.defaultValue).toBe('');
		expect(fields.notes.defaultOptions).toEqual([
			'Second note',
			'First note',
			'Third note',
		]);
		expect(fields.notes.errors).toEqual(['Notes error']);
		expect(notes[0]?.defaultValue).toBe('Second note');
		expect(notes[0]?.errors).toBe(undefined);
		expect(notes[1]?.defaultValue).toBe('First note');
		expect(notes[1]?.errors).toBe(undefined);
		expect(notes[2]?.defaultValue).toBe('Third note');
		expect(notes[2]?.errors).toBe(undefined);
	});

	test('initialize with remove intent', () => {
		const { form, fields } = serverRenderHook(() =>
			useForm<{ title: string; notes: string[] }, string[]>({
				lastResult: createResult(
					[
						['title', 'Example'],
						['notes[0]', 'First note'],
						['notes[1]', 'Second note'],
						['notes[2]', 'Third note'],
						[
							DEFAULT_INTENT_NAME,
							serializeIntent({
								type: 'remove',
								args: [
									{
										name: 'notes',
										index: 1,
									},
								],
							}),
						],
					],
					{
						error: {
							formErrors: ['Form error'],
							fieldErrors: {
								title: ['Title error'],
								notes: ['Notes error'],
								'notes[0]': ['First note error'],
								'notes[1]': ['Third note error'],
							},
						},
					},
				),
				onValidate: () => undefined,
			}),
		);
		const notes = fields.notes.getFieldList();

		expect(form.errors).toEqual(['Form error']);
		expect(fields.title.defaultValue).toBe('Example');
		expect(fields.title.errors).toBe(undefined);
		expect(fields.notes.defaultValue).toBe('');
		expect(fields.notes.defaultOptions).toEqual(['First note', 'Third note']);
		expect(fields.notes.errors).toEqual(['Notes error']);
		expect(notes[0]?.defaultValue).toBe('First note');
		expect(notes[0]?.errors).toBe(undefined);
		expect(notes[1]?.defaultValue).toBe('Third note');
		expect(notes[1]?.errors).toBe(undefined);
	});
});

describe('configureForms customization', () => {
	test('extendFieldMetadata adds custom properties', () => {
		const customized = configureForms({
			extendFieldMetadata(metadata) {
				return {
					get inputProps() {
						return {
							name: metadata.name,
							defaultValue: metadata.defaultValue,
							'aria-invalid': !metadata.valid,
							'aria-describedby': metadata.ariaDescribedBy,
						};
					},
				};
			},
		});

		const { fields } = serverRenderHook(() =>
			customized.useForm<{ title: string }, string[]>({
				id: 'test',
				lastResult: createResult([['title', 'Example']], {
					error: {
						formErrors: [],
						fieldErrors: {
							title: ['Title error'],
						},
					},
				}),
				onValidate: () => undefined,
			}),
		);

		expect(fields.title.inputProps).toEqual({
			name: 'title',
			defaultValue: 'Example',
			'aria-invalid': true,
			'aria-describedby': 'test-field-title-error',
		});
	});

	test('extendFieldMetadata sees the form props and context as ctx.form', () => {
		const customized = configureForms({
			extendFieldMetadata(_metadata, { form }) {
				return {
					get formIds() {
						return [form.props.id, form.context.formId];
					},
				};
			},
		});

		const { fields } = serverRenderHook(() =>
			customized.useForm<
				{ title: string; address: { city: string }; tags: string[] },
				string[]
			>({
				id: 'test',
				defaultValue: { tags: ['a'] },
				lastResult: null,
				onValidate: () => undefined,
			}),
		);

		expect(fields.title.formIds).toEqual(['test', 'test']);
		expect(fields.address.getFieldset().city.formIds).toEqual(['test', 'test']);
		expect(fields.tags.getFieldList()[0]?.formIds).toEqual(['test', 'test']);
	});

	test('extendFormMetadata adds custom properties', () => {
		const customized = configureForms({
			extendFormMetadata(metadata) {
				return {
					get formProps() {
						return {
							...metadata.props,
							'data-form-id': metadata.id,
							'data-valid': metadata.valid,
						};
					},
				};
			},
		});

		const { form } = serverRenderHook(() =>
			customized.useForm<{ title: string }, string[]>({
				id: 'test',
				lastResult: createResult([['title', 'Example']], {
					error: {
						formErrors: ['Form error'],
						fieldErrors: {},
					},
				}),
				onValidate: () => undefined,
			}),
		);

		expect(form.formProps).toMatchObject({
			id: 'test',
			'data-form-id': 'test',
			'data-valid': false,
		});
	});
});
