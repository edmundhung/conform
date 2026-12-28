import { assertType, describe, expectTypeOf, test } from 'vitest';
import type {
	ControlInstance,
	CreateFormOptions,
	DefaultControlValue,
	Fieldset,
	FormMetadata,
	IntentDispatcher,
	SubmissionResult,
	SubmitContext,
} from '../future';
import {
	configureForms,
	createControl,
	createForm,
	defineCustomState,
	defineIntent,
	shape,
} from '../future';

// The same cases as `useForm` and `configureForms` in @conform-to/react's type tests

const testSchema = {
	'~standard': {
		version: 1,
		vendor: 'test',
		validate: () => ({ value: { email: '' } }),
		types: {} as {
			input: { email: string; password: string };
			output: { email: string; password: string };
		},
	},
} as const;

type TestShape = { email: string; password: string };

const goToStep = defineIntent<{ step: number }>({
	parse(payload) {
		if (
			typeof payload !== 'object' ||
			payload === null ||
			!('step' in payload) ||
			typeof payload.step !== 'number'
		) {
			throw new Error('Invalid goToStep payload');
		}

		return payload;
	},
});

function formatErrors(error: {
	formErrors: string[] | null;
	fieldErrors: Record<string, string[] | null>;
}) {
	return {
		formErrors: error.formErrors?.join(', ') ?? null,
		fieldErrors: Object.fromEntries(
			Object.entries(error.fieldErrors).map(([key, messages]) => [
				key,
				messages?.join(', ') ?? null,
			]),
		),
	};
}

test('CreateFormOptions', () => {
	assertType<CreateFormOptions<TestShape>>({
		lastResult: null,
		defaultValue: new URLSearchParams('email=john%40example.com'),
	});

	assertType<CreateFormOptions<TestShape>>({
		onValidate({ error, schemaValue }) {
			expectTypeOf(schemaValue).toEqualTypeOf<undefined>();

			return {
				result: error,
				pending: Promise.resolve(null),
			};
		},
	});

	assertType<CreateFormOptions<TestShape, any, undefined, object>>({
		onValidate({ schemaValue }) {
			expectTypeOf(schemaValue).toEqualTypeOf<unknown>();

			return undefined;
		},
	});

	assertType<CreateFormOptions<TestShape>>({
		// @ts-expect-error default values follow the form shape
		defaultValue: { email: 123 },
	});
});

test('createForm', () => {
	const basicForm = createForm('form-id', {
		onValidate({ error }) {
			return error;
		},
	});
	const basicState = basicForm.initializeState();

	expectTypeOf(basicForm.getFormMetadata(basicState)).toEqualTypeOf<
		FormMetadata<string[], {}, {}, {}, Record<string, unknown>>
	>();
	expectTypeOf(
		basicForm.getFormMetadata(basicState).getFieldset(),
	).toEqualTypeOf<Fieldset<Record<string, unknown>, string[]>>();
	expectTypeOf(basicForm.intent).toEqualTypeOf<
		IntentDispatcher<Record<string, unknown>>
	>();

	// Without client validation, the server validates
	createForm('form-id', { lastResult: null });

	const errorShapeInferred = createForm('form-id', {
		onValidate({ error }) {
			return formatErrors(error);
		},
	});

	expectTypeOf(
		errorShapeInferred.getFormMetadata(errorShapeInferred.initializeState()),
	).toEqualTypeOf<FormMetadata<string, {}, {}, {}, Record<string, unknown>>>();

	// Without a schema, the fields are typed when reading them
	expectTypeOf(
		basicForm.getFormMetadata(basicState).getFieldset<TestShape>(),
	).toEqualTypeOf<Fieldset<TestShape, string[]>>();

	const schemaBasedForm = createForm('form-id', {
		schema: testSchema,
		lastResult: null,
	});
	const schemaState = schemaBasedForm.initializeState();

	expectTypeOf(
		schemaBasedForm.getFormMetadata(schemaState).getFieldset(),
	).toEqualTypeOf<Fieldset<TestShape, string[]>>();
	expectTypeOf(schemaBasedForm.intent).toEqualTypeOf<
		IntentDispatcher<TestShape>
	>();
	expectTypeOf(schemaBasedForm.handleSubmit).returns.toEqualTypeOf<
		SubmitContext<TestShape, string[], TestShape> | undefined
	>();

	createForm('form-id', {
		schema: testSchema,
		onValidate({ error, schemaValue }) {
			// @ts-expect-error The schema value is undefined when the schema validation fails
			assertType<string>(schemaValue.email);

			if (schemaValue) {
				assertType<string>(schemaValue.email);
				assertType<string>(schemaValue.password);
			}

			return error;
		},
	});

	createForm('form-id', {
		schema: testSchema,
		// @ts-expect-error default values follow the schema input
		defaultValue: { email: 123 },
	});

	const schemaWithCustomErrorShape = createForm('form-id', {
		schema: testSchema,
		onValidate({ error }) {
			return formatErrors(error);
		},
	});

	expectTypeOf(
		schemaWithCustomErrorShape
			.getFormMetadata(schemaWithCustomErrorShape.initializeState())
			.getFieldset(),
	).toEqualTypeOf<Fieldset<TestShape, string>>();

	// Options can be a getter, e.g. reading the latest options of a component
	const getterForm = createForm('form-id', () => ({
		schema: testSchema,
		onValidate({ error, schemaValue }) {
			if (schemaValue) {
				assertType<string>(schemaValue.email);
			}

			return formatErrors(error);
		},
	}));

	expectTypeOf(
		getterForm.getFormMetadata(getterForm.initializeState()).getFieldset(),
	).toEqualTypeOf<Fieldset<TestShape, string>>();

	const intentInferred = createForm('form-id', {
		intents: {
			goToStep,
		},
		onValidate({ intent, error }) {
			if (intent?.type === 'goToStep') {
				assertType<number>(intent.payload.step);
			}

			return error;
		},
	});

	expectTypeOf(intentInferred.intent).toEqualTypeOf<
		IntentDispatcher<Record<string, unknown>, { goToStep: typeof goToStep }>
	>();
	assertType<void>(intentInferred.intent.goToStep({ step: 1 }));
	assertType<string>(intentInferred.intent.goToStep.serialize({ step: 1 }));
});

test('getFormMetadata', () => {
	const form = createForm('form-id', { schema: testSchema });
	const state = form.initializeState();
	const metadata = form.getFormMetadata(state, {
		// A view library's own properties, e.g. event handlers it binds
		extraMetadata: {
			props: { id: 'form-id', noValidate: true },
		},
		extendFormMetadata(metadata) {
			return {
				formProps: { ...metadata.props, 'data-valid': metadata.valid },
			};
		},
		extendFieldMetadata(metadata, { form }) {
			return {
				inputProps: { name: metadata.name, form: form.props.id },
			};
		},
	});

	assertType<{ id: string; noValidate: boolean }>(metadata.props);
	assertType<{ id: string; noValidate: boolean; 'data-valid': boolean }>(
		metadata.formProps,
	);
	assertType<{ name: string; form: string }>(
		metadata.getFieldset().email.inputProps,
	);
	assertType<{ name: string; form: string }>(
		metadata.getField('password').inputProps,
	);
});

describe('configureForms', () => {
	test('custom validateSchema', () => {
		const custom = configureForms({
			validateSchema() {
				return {
					error: {
						formErrors: [{ message: 'Form error' }],
						fieldErrors: {
							email: [{ message: 'Email error' }],
						},
					},
				};
			},
		});

		const basicForm = custom.createForm('form-id', {
			onValidate({ error }) {
				return error;
			},
		});

		expectTypeOf(
			basicForm.getFormMetadata(basicForm.initializeState()).getFieldset(),
		).toEqualTypeOf<Fieldset<Record<string, unknown>, { message: string }[]>>();

		const schemaBasedForm = custom.createForm('form-id', {
			schema: testSchema,
			lastResult: null,
		});

		expectTypeOf(
			schemaBasedForm
				.getFormMetadata(schemaBasedForm.initializeState())
				.getFieldset(),
		).toEqualTypeOf<Fieldset<TestShape, { message: string }[]>>();

		const schemaWithCustomErrorShape = custom.createForm('form-id', {
			schema: testSchema,
			onValidate({ error }) {
				return {
					formErrors:
						error.formErrors?.map((error) => error.message).join(', ') ?? null,
					fieldErrors: {},
				};
			},
		});

		expectTypeOf(
			schemaWithCustomErrorShape
				.getFormMetadata(schemaWithCustomErrorShape.initializeState())
				.getFieldset(),
		).toEqualTypeOf<Fieldset<TestShape, string>>();
	});

	test('custom errorShape', () => {
		const custom = configureForms({
			isError: shape<{ message: string }>(),
		});

		custom.createForm('form-id', {
			// @ts-expect-error error should be match the custom shape
			onValidate({ error }) {
				return error;
			},
		});

		// @ts-expect-error onValidate is required when the custom error shape does not match the schema's error shape
		custom.createForm('form-id', { schema: testSchema, lastResult: null });

		const schemaWithCustomErrorShape = custom.createForm('form-id', {
			schema: testSchema,
			onValidate({ error }) {
				return {
					formErrors: error.formErrors
						? { message: error.formErrors.join(', '), type: 'custom' }
						: null,
					fieldErrors: {},
				};
			},
		});

		expectTypeOf(
			schemaWithCustomErrorShape
				.getFormMetadata(schemaWithCustomErrorShape.initializeState())
				.getFieldset(),
		).toEqualTypeOf<Fieldset<TestShape, { message: string; type: string }>>();
	});

	test('custom validateSchema matching custom errorShape', () => {
		const custom = configureForms({
			validateSchema() {
				return {
					error: {
						formErrors: { message: 'Form error' },
						fieldErrors: {
							email: { message: 'Email error' },
						},
					},
				};
			},
			isError: shape<{ message: string }>(),
		});

		const schemaBasedForm = custom.createForm('form-id', {
			schema: testSchema,
			lastResult: null,
		});

		expectTypeOf(
			schemaBasedForm
				.getFormMetadata(schemaBasedForm.initializeState())
				.getFieldset(),
		).toEqualTypeOf<Fieldset<TestShape, { message: string }>>();
	});

	test('custom intents', () => {
		const custom = configureForms({
			intents: {
				goToStep,
			},
		});

		const globalIntentSetup = custom.createForm('form-id', {
			onValidate({ intent, error }) {
				if (intent?.type === 'goToStep') {
					assertType<number>(intent.payload.step);
				}

				return error;
			},
		});

		expectTypeOf(globalIntentSetup.intent).toEqualTypeOf<
			IntentDispatcher<Record<string, unknown>, { goToStep: typeof goToStep }>
		>();
		assertType<void>(globalIntentSetup.intent.goToStep({ step: 1 }));

		const dispatcher = custom.createIntentDispatcher(
			document.createElement('form'),
		);

		assertType<void>(dispatcher.goToStep({ step: 1 }));
		// @ts-expect-error unknown custom intents should not be exposed without typing
		dispatcher.unknownIntent();

		const confirm = defineIntent<string>({
			parse(payload) {
				if (typeof payload !== 'string') {
					throw new Error('Invalid confirm payload');
				}

				return payload;
			},
		});
		const inlineIntentSetup = custom.createForm('form-id', {
			intents: {
				confirm,
			},
			onValidate({ intent, error }) {
				if (intent?.type === 'confirm') {
					assertType<string>(intent.payload);
				} else if (intent?.type === 'goToStep') {
					assertType<number>(intent.payload.step);
				}

				return error;
			},
		});

		expectTypeOf(inlineIntentSetup.intent).toEqualTypeOf<
			IntentDispatcher<
				Record<string, unknown>,
				{ goToStep: typeof goToStep } & { confirm: typeof confirm }
			>
		>();
		assertType<void>(inlineIntentSetup.intent.confirm('confirm'));
	});

	test('custom state and metadata', () => {
		const step = defineCustomState<number, { goToStep: typeof goToStep }>({
			initialize() {
				return 0;
			},
			reset: false,
			handleIntent(state, ctx) {
				if (ctx.intent.type === 'goToStep') {
					return ctx.intent.payload.step;
				}

				return state;
			},
		});
		const dismiss = defineIntent();
		const summary = defineCustomState<
			{ dismissed: boolean },
			{ goToStep: typeof goToStep; dismiss: typeof dismiss }
		>({
			initialize() {
				return { dismissed: false };
			},
			reset(state, ctx) {
				assertType<SubmissionResult | undefined>(ctx.result);

				return state;
			},
		});

		const custom = configureForms({
			customState: {
				step,
			},
			intents: {
				goToStep,
			},
			extendFormMetadata(form) {
				return {
					currentStep: form.customState.step,
				};
			},
			extendFieldMetadata(metadata, { form }) {
				return {
					inputProps: {
						name: metadata.name,
						'data-step': form.customState.step,
					},
				};
			},
		});

		const setup = custom.createForm('form-id', {
			intents: {
				dismiss,
			},
			customState: {
				summary,
			},
			onValidate({ error }) {
				return error;
			},
		});
		const state = setup.initializeState();
		const metadata = setup.getFormMetadata(state);

		expectTypeOf(state.customState).toEqualTypeOf<{
			step: number;
			summary: { dismissed: boolean };
		}>();
		expectTypeOf(metadata.customState).toEqualTypeOf<{
			step: number;
			summary: { dismissed: boolean };
		}>();
		expectTypeOf(metadata.currentStep).toEqualTypeOf<number>();
		expectTypeOf(
			metadata.getField('email').inputProps['data-step'],
		).toEqualTypeOf<number>();

		configureForms({
			customState: {
				// @ts-expect-error custom intents used in custom state handlers must be defined
				step,
			},
		});

		custom.createForm('form-id', {
			customState: {
				// @ts-expect-error custom intents used in custom state handlers must be defined
				summary,
			},
		});
	});
});

test('createControl', () => {
	// Assigned first, so the return type isn't inferred from `expectTypeOf`.
	// Compared through `change` and the snapshot: `toEqualTypeOf` on the whole
	// instance fails even for identical types.
	const field = { defaultValue: 'hello' as string };
	const standard = createControl();
	const text = createControl({ defaultValue: field.defaultValue });
	const multiple = createControl({ defaultValue: ['a', 'b'] as string[] });
	const checkbox = createControl({ defaultChecked: true, value: 'yes' });

	assertType<ControlInstance<DefaultControlValue>>(standard);
	expectTypeOf(standard.change)
		.parameter(0)
		.toEqualTypeOf<DefaultControlValue | null>();
	assertType<ControlInstance<string>>(text);
	expectTypeOf(text.change).parameter(0).toEqualTypeOf<string | null>();
	expectTypeOf(text.getSnapshot().defaultValue).toEqualTypeOf<
		string | null | undefined
	>();
	expectTypeOf(multiple.change).parameter(0).toEqualTypeOf<string[] | null>();
	assertType<ControlInstance<boolean, string>>(checkbox);
	expectTypeOf(checkbox.getSnapshot().defaultValue).toEqualTypeOf<
		string | null | undefined
	>();
	checkbox.change(true);
	// @ts-expect-error a checkbox changes with a boolean
	checkbox.change('yes');

	const range = createControl({
		defaultValue: { start: '2026-01-01', end: '2026-01-07' },
		parse(payload) {
			if (
				typeof payload !== 'object' ||
				payload === null ||
				!('start' in payload) ||
				!('end' in payload) ||
				typeof payload.start !== 'string' ||
				typeof payload.end !== 'string'
			) {
				throw new Error('Invalid range');
			}

			return { start: payload.start, end: payload.end };
		},
	});

	expectTypeOf(range.getSnapshot().payload).toEqualTypeOf<
		{ start: string; end: string } | null | undefined
	>();
	range.change({ start: '2026-02-01', end: '2026-02-07' });
	// @ts-expect-error the value follows `parse`
	range.change('2026-02-01');

	// Options can be a getter, e.g. reading the latest options of a component
	const getter = createControl(() => ({ defaultValue: 'hello' }));

	assertType<ControlInstance<string>>(getter);
	expectTypeOf(getter.change).parameter(0).toEqualTypeOf<string | null>();
});
