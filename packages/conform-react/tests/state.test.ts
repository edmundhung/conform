import {
	describe,
	test,
	expect,
	vi,
	beforeAll,
	afterAll,
	beforeEach,
} from 'vitest';
import {
	DEFAULT_INTENT_NAME,
	defaultSerialize,
} from '../../conform-dom/future/base';
import { defineCustomState } from '../../conform-dom/future/state';
import {
	getDefaultPayload,
	getDefaultOptions,
	getDefaultValue,
	getErrors,
	getFieldErrors,
	hasFieldError,
	isValid,
	getListKey,
	initializeState,
	invalidateState,
	isTouched,
	updateState,
	isDefaultChecked,
	getDefaultListKey,
	pruneListKeys,
	getFormMetadata,
	getField,
	getFieldset,
	getFieldList,
	initializeCustomState,
	mergeCustomStateHandlers,
	updateCustomState,
} from '../../conform-dom/future/state';
import { defineIntent } from '@conform-to/dom/future';
import { serializeIntent } from '../../conform-dom/future/intent';
import { getPathArray, updatePathValue } from '../../conform-dom/future/util';
import type { FormContext } from '../../conform-dom/future/types';
import { createAction } from './helpers';

function createContext(
	customized?: Partial<FormContext<any>>,
): FormContext<any> {
	return {
		formId: 'test-id',
		intentName: DEFAULT_INTENT_NAME,
		serialize: defaultSerialize,
		constraint: null,
		state: initializeState(),
		...customized,
	};
}

describe('form state', () => {
	beforeAll(() => {
		vi.spyOn(Math, 'random').mockReturnValue(1);
		vi.useFakeTimers({ now: 0 });
	});

	beforeEach(() => {
		vi.setSystemTime(0);
	});

	afterAll(() => {
		vi.useRealTimers();
	});

	test('touched fields', () => {
		const context = createContext();

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['address.city', ''],
					['tags[0]', ''],
				],
			}),
		);

		const touchedFields = context.state.touchedFields;

		expect(touchedFields).toEqual([
			'',
			'address',
			'address.city',
			'tags',
			'tags[0]',
		]);

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['address.city', 'London'],
					['tags[0]', ''],
				],
			}),
		);

		expect(context.state.touchedFields).toBe(touchedFields);
	});

	test('errors of nested fields', () => {
		const context = createContext();
		const error = {
			formErrors: null,
			fieldErrors: {
				'items[0].name': ['Name is required'],
				'items[1]': ['Item is invalid'],
				item: ['Item is required'],
			},
		};

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['items[0].name', ''],
					['items[1].name', 'x'],
					['item', ''],
				],
				error,
			}),
		);

		expect(isValid(context.state)).toBe(false);
		expect(isValid(context.state, 'items')).toBe(false);
		expect(isValid(context.state, 'items[0]')).toBe(false);
		expect(isValid(context.state, 'items[1].name')).toBe(true);
		expect(isValid(context.state, 'items[2]')).toBe(true);
		expect(getFieldErrors(context.state, 'items')).toEqual({
			'[0].name': ['Name is required'],
			'[1]': ['Item is invalid'],
		});
		expect(getFieldErrors(context.state, 'item')).toEqual({});
		expect(hasFieldError(error, 'items')).toBe(true);
		expect(hasFieldError(error, 'items[1]')).toBe(true);
		expect(hasFieldError(error, 'items[2]')).toBe(false);
	});

	test('errors with names that are not valid field names', () => {
		const context = createContext();
		// Longer than a field name can be, e.g. from a value sent with a crafted intent
		const longName = `items[0].${'a'.repeat(1100)}`;

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['items[0].name', ''],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['items'] }),
					],
				],
				error: {
					formErrors: null,
					fieldErrors: {
						'items[0].name': ['Name is required'],
						[longName]: ['Invalid'],
					},
				},
			}),
		);

		expect(context.state.touchedFields).toContain('items[0].name');
		expect(getFieldErrors(context.state, 'items')).toEqual({
			'[0].name': ['Name is required'],
		});
	});

	test('touched fields with intents on nested fields', () => {
		const context = createContext();
		const entries: Array<[string, string]> = [
			['item', ''],
			['items[0].name', ''],
			['items[1].name', ''],
		];

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					...entries,
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['items[0]'] }),
					],
				],
			}),
		);

		expect(context.state.touchedFields).toEqual(['items[0]', 'items[0].name']);
		expect(isTouched(context.state, 'items')).toBe(true);
		expect(isTouched(context.state, 'items[1]')).toBe(false);
		expect(isTouched(context.state, 'item')).toBe(false);

		context.state = updateState(
			initializeState(),
			createAction({
				type: 'client',
				entries: [
					...entries,
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'update',
							args: [{ name: 'items', index: 1, value: { name: '' } }],
						}),
					],
				],
			}),
		);

		expect(context.state.touchedFields).toEqual(['items[1]', 'items[1].name']);
		expect(isTouched(context.state, 'items')).toBe(true);
		expect(isTouched(context.state, 'items[0]')).toBe(false);
	});

	test('default submission', () => {
		const context = createContext();

		// Test client validation with empty fields
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', ''],
					['password', ''],
				],
				error: {
					fieldErrors: {
						username: ['Username is required'],
						password: ['Password is required'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is required',
		]);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is required',
		]);

		// Test client validation with valid username
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', ''],
				],
				error: {
					fieldErrors: {
						password: ['Password is required'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is required',
		]);

		// Test client validation with no errors
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'my-secret-password'],
				],
				error: null,
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test server validation
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['username', 'edmund'],
					['password', 'my-secret-password'],
				],
				error: {
					formErrors: ['Something went wrong'],
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('my-secret-password');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toEqual(['Something went wrong']);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test client validation with the same form value after server validation
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'my-secret-password'],
				],
				error: null,
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('my-secret-password');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toEqual(['Something went wrong']);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test client validation with the form value updated after server validation
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'secret-password'],
				],
				error: null,
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('my-secret-password');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test server validation with a reset result
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['username', 'edmund'],
					['password', 'secret-password'],
				],
				reset: true,
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(false);
		expect(isTouched(context.state, 'username')).toBe(false);
		expect(isTouched(context.state, 'password')).toBe(false);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test async validation - Setup client error state (1/3)
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', ''],
					['password', ''],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['username'] }),
					],
				],
				error: {
					fieldErrors: {
						username: ['Username is required'],
						password: ['Password is required'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(false);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is required',
		]);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test async validation - Client validation result (2/3)
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'secret-password'],
				],
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is required',
		]);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is required',
		]);

		// Test async validation - Server validation result (3/3)
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['username', 'edmund'],
					['password', 'secret-password'],
				],
				error: {
					formErrors: ['Something went wrong'],
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('secret-password');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toEqual(['Something went wrong']);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);
	});

	test('validate fields', () => {
		const context = createContext();

		// Test validating one field
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', ''],
					['password', ''],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['username'] }),
					],
				],
				error: {
					fieldErrors: {
						username: ['Username is required'],
						password: ['Password is required'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(false);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is required',
		]);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Testing validating another field
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', ''],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['password'] }),
					],
				],
				error: {
					fieldErrors: {
						username: ['Username is invalid'],
						password: ['Password is required'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is invalid',
		]);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is required',
		]);

		// Test resetting state with a reset intent
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'my-password'],
					[DEFAULT_INTENT_NAME, serializeIntent({ type: 'reset', args: [] })],
				],
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(false);
		expect(isTouched(context.state, 'username')).toBe(false);
		expect(isTouched(context.state, 'password')).toBe(false);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test resetting form with null value
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'my-password'],
					[DEFAULT_INTENT_NAME, serializeIntent({ type: 'reset', args: [] })],
				],
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(false);
		expect(isTouched(context.state, 'username')).toBe(false);
		expect(isTouched(context.state, 'password')).toBe(false);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test validating the whole form with async validation - Pre-populate error state (1/4)
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', ''],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['username'] }),
					],
				],
				error: {
					fieldErrors: {
						username: ['Username is invalid'],
						password: ['Password is required'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(false);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is invalid',
		]);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Test validating the whole form with async validation - Client Validating (2/3)
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'my-password'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: [] }),
					],
				],
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is invalid',
		]);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is required',
		]);

		// Test validating the whole form with async validation - Server Validating (3/3)
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['username', 'edmund'],
					['password', 'my-password'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: [] }),
					],
				],
				error: {
					formErrors: ['Something went wrong'],
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('my-password');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toEqual(['Something went wrong']);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);
	});

	test('update fields', () => {
		const context = createContext({
			state: initializeState({
				defaultValue: {
					username: 'example',
					password: '*******',
				},
			}),
		});

		expect(getDefaultValue(context, 'username')).toBe('example');
		expect(getDefaultValue(context, 'password')).toBe('*******');
		expect(isTouched(context.state)).toBe(false);
		expect(isTouched(context.state, 'username')).toBe(false);
		expect(isTouched(context.state, 'password')).toBe(false);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toBe(undefined);

		// Update state with client validation result
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'edmund'],
					['password', 'my-secret-password'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'update',
							args: [
								{
									name: 'password',
									value: '',
								},
							],
						}),
					],
				],
				error: {
					fieldErrors: {
						username: ['Username is invalid'],
						password: ['Password is incorrect'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(false);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is incorrect',
		]);

		// Update state with server error without applying the update intent
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['username', 'example'],
					['password', '*******'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'update',
							args: [
								{
									name: '',
									value: {
										username: 'edmund',
										password: '',
									},
								},
							],
						}),
					],
				],
				error: {
					fieldErrors: {
						username: ['Username is invalid'],
						password: ['Password is required'],
					},
				},
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(false);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toBe(undefined);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is required',
		]);

		// Update state with the intent on client side
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['username', 'example'],
					['password', '*******'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'update',
							args: [
								{
									name: '',
									value: {
										username: 'edmund',
										password: '',
									},
								},
							],
						}),
					],
				],
			}),
		);

		expect(getDefaultValue(context, 'username')).toBe('edmund');
		expect(getDefaultValue(context, 'password')).toBe('');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'username')).toBe(true);
		expect(isTouched(context.state, 'password')).toBe(true);
		expect(getErrors(context.state)).toBe(undefined);
		expect(getErrors(context.state, 'username')).toEqual([
			'Username is invalid',
		]);
		expect(getErrors(context.state, 'password')).toEqual([
			'Password is required',
		]);
	});

	test('invalidateState only clears state at or below changed paths', () => {
		const state = {
			...initializeState(),
			listKeys: {
				'profile.tags': ['one'],
				'profile.tags[0].labels': ['two'],
				'profile.tagsExtra': ['three'],
			},
			touchedFields: [
				'',
				'profile',
				'profile.name',
				'profile.tags',
				'profile.tags[0]',
				'profile.tagsExtra[0]',
				'address.city',
			],
		};
		const previous = {
			profile: { name: 'Jane', tags: [{ labels: ['A'] }], tagsExtra: ['B'] },
			address: { city: 'London' },
		};
		const next = {
			profile: { ...previous.profile, name: 'John', tags: [] },
		};
		const result = invalidateState(state, previous, next);

		expect(result.listKeys).toEqual({ 'profile.tagsExtra': ['three'] });
		expect(result.touchedFields).toEqual([
			'',
			'profile',
			'profile.tagsExtra[0]',
		]);
		expect(invalidateState(state, previous, { ...previous, note: 'new' })).toBe(
			state,
		);
	});

	test('resolve handlers invalidate stale touched fields when list shape changes', () => {
		const duplicateTask = {
			duplicateTask: defineIntent<
				(name: string, index: number) => void,
				{ name: string; index: number }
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

					list.splice(payload.index, 0, item);

					return updatePathValue(value, payload.name, list);
				},
				touch({ name, payload }) {
					return name === payload.name;
				},
			}),
		};
		const context = createContext({
			state: initializeState({
				defaultValue: {
					tasks: ['Task A', 'Task B'],
				},
			}),
		});

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['tasks[0]', 'Task A'],
					['tasks[1]', 'Task B'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['tasks[1]'] }),
					],
				],
			}),
		);

		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(true);

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				handlers: duplicateTask,
				entries: [
					['tasks[0]', 'Task A'],
					['tasks[1]', 'Task B'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'duplicateTask',
							args: ['tasks', 0],
						}),
					],
				],
			}),
		);

		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Task A',
			'Task A',
			'Task B',
		]);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
		expect(isTouched(context.state, 'tasks[2]')).toBe(false);
	});

	test('submission with empty array', () => {
		const context = createContext();

		// Test array errors with no items
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [['title', '']],
				error: {
					fieldErrors: {
						title: ['Title is required'],
						tasks: ['At least one task is required'],
					},
				},
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([]);
		expect(getDefaultValue(context, 'title')).toBe('');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([]);
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(true);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(getErrors(context.state, 'title')).toEqual(['Title is required']);
		expect(getErrors(context.state, 'tasks')).toEqual([
			'At least one task is required',
		]);
	});

	test('fields named like a built-in member', () => {
		const context = createContext({
			state: initializeState({
				defaultValue: { toString: ['a', 'b'] },
			}),
		});

		// A list named `toString` gets its own keys, not the built-in function
		expect(getListKey(context, 'toString')).toEqual([
			'0-toString[0]',
			'0-toString[1]',
		]);

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['toString[0]', 'a'],
					['toString[1]', 'b'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'insert',
							args: [{ name: 'toString' }],
						}),
					],
				],
			}),
		);

		// Inserting an item keeps the keys of the items already there
		expect(getListKey(context, 'toString').slice(0, 2)).toEqual([
			'0-toString[0]',
			'0-toString[1]',
		]);
		expect(getListKey(context, 'toString')).toHaveLength(3);

		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['valueOf', ''],
					['email', ''],
				],
				error: { fieldErrors: { email: ['Required'] } },
			}),
		);

		// A field has no errors unless it has its own, even if another field has one
		expect(isTouched(context.state, 'valueOf')).toBe(true);
		expect(getErrors(context.state, 'valueOf')).toBe(undefined);
		expect(getErrors(context.state, 'email')).toEqual(['Required']);
	});

	test('modify list on the client', () => {
		const context = createContext({
			state: initializeState({
				defaultValue: {
					title: 'My Tasks',
					tasks: ['Default task 1', 'Default task 2'],
				},
			}),
		});

		expect(getListKey(context, 'tasks')).toEqual(['0-tasks[0]', '0-tasks[1]']);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Default task 1',
			'Default task 2',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('Default task 2');
		expect(isTouched(context.state)).toBe(false);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(false);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);

		const previousState = context.state;

		// Test a no-op reorder preserves fallback list key identity
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Default task 1'],
					['tasks[1]', 'Default task 2'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'reorder',
							args: [
								{
									name: 'tasks',
									from: 1,
									to: 1,
								},
							],
						}),
					],
				],
			}),
		);

		expect(context.state.listKeys).toBe(previousState.listKeys);
		expect(getListKey(context, 'tasks')).toEqual(['0-tasks[0]', '0-tasks[1]']);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Default task 1',
			'Default task 2',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('Default task 2');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);

		// Test inserting an item
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Default task 1'],
					['tasks[1]', 'Default task 2'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'insert',
							args: [
								{
									name: 'tasks',
									defaultValue: 'New task',
								},
							],
						}),
					],
				],
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([
			'0-tasks[0]',
			'0-tasks[1]',
			'0',
		]);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Default task 1',
			'Default task 2',
			'New task',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('Default task 2');
		expect(getDefaultValue(context, 'tasks[2]')).toBe('New task');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
		expect(isTouched(context.state, 'tasks[2]')).toBe(false);

		// Test validating an item
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Default task 1'],
					['tasks[1]', 'Default task 2'],
					['tasks[2]', 'New task'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({ type: 'validate', args: ['tasks[1]'] }),
					],
				],
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([
			'0-tasks[0]',
			'0-tasks[1]',
			'0',
		]);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Default task 1',
			'Default task 2',
			'New task',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('Default task 2');
		expect(getDefaultValue(context, 'tasks[2]')).toBe('New task');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(true);
		expect(isTouched(context.state, 'tasks[2]')).toBe(false);

		context.state = updateState(
			context.state,
			createAction({
				type: 'client:async',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Default task 1'],
					['tasks[1]', 'Default task 2'],
					['tasks[2]', 'New task'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'insert',
							args: [
								{
									name: 'tasks',
									index: 0,
									defaultValue: 'Async task',
								},
							],
						}),
					],
				],
				error: null,
			}),
		);

		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Default task 1',
			'Default task 2',
			'New task',
		]);
		expect(isTouched(context.state, 'tasks[1]')).toBe(true);
		expect(isTouched(context.state, 'tasks[2]')).toBe(false);

		// Test inserting an item at a specific index
		vi.advanceTimersByTime(1);
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Default task 1'],
					['tasks[1]', 'Default task 2'],
					['tasks[2]', 'New task'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'insert',
							args: [
								{
									name: 'tasks',
									defaultValue: 'Urgent task',
									index: 0,
								},
							],
						}),
					],
				],
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([
			'1',
			'0-tasks[0]',
			'0-tasks[1]',
			'0',
		]);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Urgent task',
			'Default task 1',
			'Default task 2',
			'New task',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Urgent task');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[2]')).toBe('Default task 2');
		expect(getDefaultValue(context, 'tasks[3]')).toBe('New task');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
		expect(isTouched(context.state, 'tasks[2]')).toBe(true);
		expect(isTouched(context.state, 'tasks[3]')).toBe(false);

		const listKeys = context.state.listKeys;
		const taskListKeys = listKeys.tasks;

		// Test a no-op reorder preserves list key identity
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Urgent task'],
					['tasks[1]', 'Default task 1'],
					['tasks[2]', 'Default task 2'],
					['tasks[3]', 'New task'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'reorder',
							args: [
								{
									name: 'tasks',
									from: 1,
									to: 1,
								},
							],
						}),
					],
				],
			}),
		);

		expect(context.state.listKeys).toBe(listKeys);
		expect(context.state.listKeys.tasks).toBe(taskListKeys);

		// Test reordering items
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Urgent task'],
					['tasks[1]', 'Default task 1'],
					['tasks[2]', 'Default task 2'],
					['tasks[3]', 'New task'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'reorder',
							args: [
								{
									name: 'tasks',
									from: 3,
									to: 1,
								},
							],
						}),
					],
				],
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([
			'1',
			'0',
			'0-tasks[0]',
			'0-tasks[1]',
		]);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Urgent task',
			'New task',
			'Default task 1',
			'Default task 2',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Urgent task');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('New task');
		expect(getDefaultValue(context, 'tasks[2]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[3]')).toBe('Default task 2');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
		expect(isTouched(context.state, 'tasks[2]')).toBe(false);
		expect(isTouched(context.state, 'tasks[3]')).toBe(true);

		// Test whether client async validation will skip applying the reorder intent
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Urgent task'],
					['tasks[1]', 'Default task 1'],
					['tasks[2]', 'Default task 2'],
					['tasks[3]', 'New task'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'reorder',
							args: [
								{
									name: 'tasks',
									from: 3,
									to: 1,
								},
							],
						}),
					],
				],
				error: {
					formErrors: ['Some tasks are too urgent'],
					fieldErrors: {
						'tasks[0]': ['The task is too urgent'],
					},
				},
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([
			'1',
			'0',
			'0-tasks[0]',
			'0-tasks[1]',
		]);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Urgent task',
			'New task',
			'Default task 1',
			'Default task 2',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Urgent task');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('New task');
		expect(getDefaultValue(context, 'tasks[2]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[3]')).toBe('Default task 2');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
		expect(isTouched(context.state, 'tasks[2]')).toBe(false);
		expect(isTouched(context.state, 'tasks[3]')).toBe(true);
		expect(getErrors(context.state)).toEqual(['Some tasks are too urgent']);
		expect(getErrors(context.state, 'tasks')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[0]')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[1]')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[2]')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[3]')).toBe(undefined);

		// Test removing an item
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Urgent task'],
					['tasks[1]', 'New task'],
					['tasks[2]', 'Default task 1'],
					['tasks[3]', 'Default task 2'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'remove',
							args: [
								{
									name: 'tasks',
									index: 2,
								},
							],
						}),
					],
				],
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual(['1', '0', '0-tasks[1]']);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Urgent task',
			'New task',
			'Default task 2',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Urgent task');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('New task');
		expect(getDefaultValue(context, 'tasks[2]')).toBe('Default task 2');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
		expect(isTouched(context.state, 'tasks[2]')).toBe(true);

		// Test whether client async validation will skip applying the remove intent
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Urgent task'],
					['tasks[1]', 'New task'],
					['tasks[2]', 'Default task 1'],
					['tasks[3]', 'Default task 2'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'remove',
							args: [
								{
									name: 'tasks',
									index: 2,
								},
							],
						}),
					],
				],
				error: {
					formErrors: ['Oops'],
					fieldErrors: {
						'tasks[0]': ['This task is too urgent'],
					},
				},
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual(['1', '0', '0-tasks[1]']);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Urgent task',
			'New task',
			'Default task 2',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Urgent task');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('New task');
		expect(getDefaultValue(context, 'tasks[2]')).toBe('Default task 2');
		expect(isTouched(context.state)).toBe(true);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(true);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
		expect(isTouched(context.state, 'tasks[2]')).toBe(true);
		expect(getErrors(context.state)).toEqual(['Oops']);
		expect(getErrors(context.state, 'tasks')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[0]')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[1]')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[2]')).toBe(undefined);
		expect(getErrors(context.state, 'tasks[3]')).toBe(undefined);

		// Test resetting the form
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Urgent task'],
					['tasks[1]', 'New task'],
					['tasks[2]', 'Default task 2'],
					[DEFAULT_INTENT_NAME, serializeIntent({ type: 'reset', args: [] })],
				],
				defaultValue: context.state.defaultValue,
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual(['1-tasks[0]', '1-tasks[1]']);
		expect(getDefaultValue(context, 'title')).toBe('My Tasks');
		expect(getDefaultValue(context, 'tasks')).toBe('');
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Default task 1',
			'Default task 2',
		]);
		expect(getDefaultValue(context, 'tasks[0]')).toBe('Default task 1');
		expect(getDefaultValue(context, 'tasks[1]')).toBe('Default task 2');
		expect(isTouched(context.state)).toBe(false);
		expect(isTouched(context.state, 'title')).toBe(false);
		expect(isTouched(context.state, 'tasks')).toBe(false);
		expect(isTouched(context.state, 'tasks[0]')).toBe(false);
		expect(isTouched(context.state, 'tasks[1]')).toBe(false);
	});

	test('server response with target value', () => {
		const context = createContext({
			state: initializeState({
				defaultValue: {
					title: 'My Tasks',
					tasks: ['Task 1', 'Task 2', 'Task 3'],
				},
			}),
		});

		// Modify list on client to establish custom list keys
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Task 1'],
					['tasks[1]', 'Task 2'],
					['tasks[2]', 'Task 3'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'insert',
							args: [
								{
									name: 'tasks',
									defaultValue: 'Task 4',
								},
							],
						}),
					],
				],
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([
			'0-tasks[0]',
			'0-tasks[1]',
			'0-tasks[2]',
			'0',
		]);
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Task 1',
			'Task 2',
			'Task 3',
			'Task 4',
		]);

		// Test server response with target value with same array length
		// List keys should be PRESERVED
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Task 1'],
					['tasks[1]', 'Task 2'],
					['tasks[2]', 'Task 3'],
					['tasks[3]', 'Task 4'],
				],
				targetValue: {
					title: 'My Tasks',
					tasks: ['Updated 1', 'Updated 2', 'Updated 3', 'Updated 4'],
				},
			}),
		);

		// Keys should be PRESERVED (same as before)
		expect(getListKey(context, 'tasks')).toEqual([
			'0-tasks[0]',
			'0-tasks[1]',
			'0-tasks[2]',
			'0',
		]);
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Updated 1',
			'Updated 2',
			'Updated 3',
			'Updated 4',
		]);
		expect(isTouched(context.state)).toBe(true);

		// Test server response with target value with different array length
		// List keys should be PRUNED
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Updated 1'],
					['tasks[1]', 'Updated 2'],
					['tasks[2]', 'Updated 3'],
					['tasks[3]', 'Updated 4'],
				],
				targetValue: {
					title: 'My Tasks',
					tasks: ['Final 1'],
				},
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual(['0-tasks[0]']);
		expect(getDefaultOptions(context, 'tasks')).toEqual(['Final 1']);
		expect(getDefaultPayload(context, 'tasks')).toEqual(['Final 1']);
		expect(isTouched(context.state)).toBe(true);

		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Updated 1'],
					['tasks[1]', 'Updated 2'],
					['tasks[2]', 'Updated 3'],
					['tasks[3]', 'Updated 4'],
				],
				targetValue: {
					title: 'My Tasks',
					tasks: null,
				},
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([]);
		expect(getDefaultOptions(context, 'tasks')).toEqual([]);
		expect(getDefaultPayload(context, 'tasks')).toBe(null);
		expect(isTouched(context.state)).toBe(true);
	});

	test('server reset with list', () => {
		const context = createContext({
			state: initializeState({
				defaultValue: {
					title: 'My Tasks',
					tasks: ['Task 1', 'Task 2', 'Task 3'],
				},
			}),
		});

		// Modify list on client to establish custom list keys
		context.state = updateState(
			context.state,
			createAction({
				type: 'client',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Task 1'],
					['tasks[1]', 'Task 2'],
					['tasks[2]', 'Task 3'],
					[
						DEFAULT_INTENT_NAME,
						serializeIntent({
							type: 'insert',
							args: [
								{
									name: 'tasks',
									defaultValue: 'Task 4',
								},
							],
						}),
					],
				],
			}),
		);

		expect(getListKey(context, 'tasks')).toEqual([
			'0-tasks[0]',
			'0-tasks[1]',
			'0-tasks[2]',
			'0',
		]);

		// Test server reset with target value - should create NEW list keys with new resetKey
		vi.advanceTimersByTime(1);
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Task 1'],
					['tasks[1]', 'Task 2'],
					['tasks[2]', 'Task 3'],
					['tasks[3]', 'Task 4'],
				],
				reset: true,
				targetValue: {
					title: 'My Tasks',
					tasks: ['Reset 1', 'Reset 2'],
				},
			}),
		);

		// New resetKey '1', completely new list keys
		expect(getListKey(context, 'tasks')).toEqual(['1-tasks[0]', '1-tasks[1]']);
		expect(getDefaultOptions(context, 'tasks')).toEqual(['Reset 1', 'Reset 2']);
		expect(isTouched(context.state)).toBe(false); // Reset clears touched

		// Test server reset without target value - should reset to defaultValue
		vi.advanceTimersByTime(1);
		context.state = updateState(
			context.state,
			createAction({
				type: 'server',
				entries: [
					['title', 'My Tasks'],
					['tasks[0]', 'Reset 1'],
					['tasks[1]', 'Reset 2'],
				],
				reset: true,
				defaultValue: {
					title: 'My Tasks',
					tasks: ['Task 1', 'Task 2', 'Task 3'],
				},
			}),
		);

		// New resetKey '2', list keys based on defaultValue
		expect(getListKey(context, 'tasks')).toEqual([
			'2-tasks[0]',
			'2-tasks[1]',
			'2-tasks[2]',
		]);
		expect(getDefaultOptions(context, 'tasks')).toEqual([
			'Task 1',
			'Task 2',
			'Task 3',
		]);
		expect(isTouched(context.state)).toBe(false);
	});
});

test('isDefaultChecked', () => {
	// Test with boolean checkbox values
	const context = createContext({
		state: initializeState({
			defaultValue: {
				subscribe: true,
				notifications: false,
			},
		}),
	});

	expect(isDefaultChecked(context, 'subscribe')).toBe(true);
	expect(isDefaultChecked(context, 'notifications')).toBe(false);

	// Test with 'on' value (checkbox default)
	const contextWithOn = createContext({
		state: initializeState({
			defaultValue: {
				subscribe: 'on',
				notifications: '',
			},
		}),
	});

	expect(isDefaultChecked(contextWithOn, 'subscribe')).toBe(true);
	expect(isDefaultChecked(contextWithOn, 'notifications')).toBe(false);

	// Test with undefined/missing values
	expect(isDefaultChecked(createContext(), 'missing')).toBe(false);
});

test('default field serialization receives the field name', () => {
	const serialize = vi.fn((value, ctx: { name: string | undefined }) => {
		if (ctx.name === 'json') {
			return JSON.stringify(value);
		}

		return value == null ? value : String(value);
	});
	const context = createContext({
		state: initializeState({
			defaultValue: {
				json: {
					foo: 'bar',
				},
			},
		}),
		serialize,
	});

	expect(getDefaultValue(context, 'json')).toBe('{"foo":"bar"}');
	expect(getDefaultPayload(context, 'json')).toBe('{"foo":"bar"}');
	expect(serialize).toHaveBeenCalledWith(
		{ foo: 'bar' },
		expect.objectContaining({ name: 'json' }),
	);
});

test('field metadata serialize override updates default values', () => {
	const context = createContext({
		state: initializeState({
			defaultValue: {
				metadata: {
					foo: 'bar',
				},
			},
		}),
		serialize(value, ctx) {
			if (ctx.name === 'metadata') {
				return typeof value === 'string' || value == null
					? value
					: JSON.stringify(value);
			}

			return defaultSerialize(value);
		},
	});
	const field = getField(context, {
		form: getFormMetadata(context),
		name: 'metadata',
	});

	expect(field.defaultValue).toBe('{"foo":"bar"}');
	expect(field.defaultPayload).toBe('{"foo":"bar"}');
});

test('getDefaultPayload', () => {
	const context = createContext({
		state: initializeState({
			defaultValue: {
				address: {
					street: '',
					postcode: null,
					city: 'London',
				},
				tasks: ['', 'Buy groceries', ''],
				username: '',
			},
		}),
	});

	expect(getDefaultPayload(context, 'address')).toEqual({
		street: '',
		postcode: null,
		city: 'London',
	});
	expect(getDefaultPayload(context, 'tasks')).toEqual([
		'',
		'Buy groceries',
		'',
	]);
	expect(getDefaultPayload(context, 'username')).toBe('');
});

test('getDefaultListKey', () => {
	const prefix = 'test-prefix';
	const initialValue = {
		items: ['item1', 'item2', 'item3'],
		nested: {
			list: ['a', 'b'],
		},
	};

	// Test simple array
	expect(getDefaultListKey(prefix, initialValue, 'items')).toEqual([
		'test-prefix-items[0]',
		'test-prefix-items[1]',
		'test-prefix-items[2]',
	]);

	// Test nested array
	expect(getDefaultListKey(prefix, initialValue, 'nested.list')).toEqual([
		'test-prefix-nested.list[0]',
		'test-prefix-nested.list[1]',
	]);

	// Test empty array
	expect(getDefaultListKey(prefix, { empty: [] }, 'empty')).toEqual([]);

	// Test non-existent field
	expect(getDefaultListKey(prefix, initialValue, 'missing')).toEqual([]);

	// Test a value that isn't a list, e.g. from a crafted link
	expect(getDefaultListKey(prefix, { items: 'x' }, 'items')).toEqual([]);
	expect(getDefaultListKey(prefix, { items: { 0: 'x' } }, 'items')).toEqual([]);
});

test('pruneListKeys', () => {
	const listKeys = { items: ['a', 'b'], tags: ['c'] };

	// Keep the keys if every list has the same length
	expect(pruneListKeys(listKeys, { items: ['x', 'y'], tags: ['z'] })).toBe(
		listKeys,
	);

	// Remove the keys of a list with a different length
	expect(pruneListKeys(listKeys, { items: ['x'], tags: ['z'] })).toEqual({
		tags: ['c'],
	});

	// Remove the keys of a value that isn't a list anymore
	expect(pruneListKeys(listKeys, { items: 'x', tags: ['z'] })).toEqual({
		tags: ['c'],
	});
});

test('getFormMetadata', () => {
	const context = createContext({
		state: initializeState({
			defaultValue: { username: 'test' },
		}),
		serialize: (value) => value?.toString(),
	});

	// Add some touched fields and errors
	context.state = updateState(
		context.state,
		createAction({
			type: 'client',
			entries: [
				['username', ''],
				['password', ''],
			],
			error: {
				formErrors: ['Form error'],
				fieldErrors: {
					username: ['Username required'],
					password: ['Password required'],
				},
			},
		}),
	);

	let metadata = getFormMetadata(context);

	// Test basic properties
	expect(metadata.id).toBe('test-id');
	expect(metadata.intentName).toBe(DEFAULT_INTENT_NAME);
	expect(metadata.key).toBe(context.state.resetKey);
	expect(metadata.errorId).toBe('test-id-form-error');
	expect(metadata.descriptionId).toBe('test-id-form-description');
	expect(metadata.errors).toEqual(['Form error']);
	expect(metadata.fieldErrors).toEqual({
		username: ['Username required'],
		password: ['Password required'],
	});
	expect(metadata.touched).toBe(true);
	expect(metadata.valid).toBe(false);

	// Test methods exist
	expect(typeof metadata.getField).toBe('function');
	expect(typeof metadata.getFieldset).toBe('function');
	expect(typeof metadata.getFieldList).toBe('function');

	// Test form with only form-level error
	context.state = updateState(
		context.state,
		createAction({
			type: 'client',
			entries: [
				['username', 'test'],
				['password', 'secret'],
			],
			error: {
				formErrors: ['Something went wrong'],
			},
		}),
	);

	metadata = getFormMetadata(context);

	expect(metadata.errors).toEqual(['Something went wrong']);
	expect(metadata.valid).toBe(false);
	expect(metadata.fieldErrors).toEqual({});

	// Test form with no errors
	context.state = updateState(
		context.state,
		createAction({
			type: 'client',
			entries: [
				['username', 'test'],
				['password', 'secret'],
			],
			error: null,
		}),
	);
	metadata = getFormMetadata(context);

	expect(metadata.errors).toBe(undefined);
	expect(metadata.valid).toBe(true);
	expect(metadata.fieldErrors).toEqual({});
});

test('getField', () => {
	const context = createContext({
		state: initializeState({
			defaultValue: {
				username: 'test-user',
				profile: { age: 25 },
				tags: ['react', 'typescript'],
			},
		}),
		constraint: {
			username: { required: true, minLength: 3 },
			avatar: { accept: 'image/*' },
		},
	});

	// Add touched field
	context.state = updateState(
		context.state,
		createAction({
			type: 'client',
			entries: [
				['username', 'test-user'],
				['tags', 'react'],
				['tags', 'typescript'],
			],
			error: {
				fieldErrors: {
					username: ['Username taken'],
				},
			},
		}),
	);

	const usernameField = getField(context, {
		form: getFormMetadata(context),
		name: 'username',
		key: 'unique-key',
	});

	// Test basic properties
	expect(usernameField.id).toBe('test-id-field-username');
	expect(usernameField.name).toBe('username');
	expect(usernameField.key).toBe('unique-key');
	expect(usernameField.descriptionId).toBe(
		'test-id-field-username-description',
	);
	expect(usernameField.errorId).toBe('test-id-field-username-error');
	expect(usernameField.formId).toBe('test-id');

	// Test constraint properties
	expect(usernameField.required).toBe(true);
	expect(usernameField.minLength).toBe(3);

	const avatarField = getField(context, {
		form: getFormMetadata(context),
		name: 'avatar',
	});
	expect(avatarField.accept).toBe('image/*');

	// Test computed properties
	expect(usernameField.defaultValue).toBe('test-user');
	expect(usernameField.touched).toBe(true);
	expect(usernameField.valid).toBe(false);
	expect(usernameField.errors).toEqual(['Username taken']);
	expect(usernameField.fieldErrors).toEqual({}); // No child fields, so empty
	expect(usernameField.ariaInvalid).toBe(true);
	expect(usernameField.ariaDescribedBy).toBe('test-id-field-username-error');

	const tagsField = getField(context, {
		form: getFormMetadata(context),
		name: 'tags',
	});

	expect(tagsField.defaultOptions).toEqual(['react', 'typescript']);
	expect(tagsField.touched).toBe(true);
	expect(tagsField.valid).toBe(true);
	expect(tagsField.errors).toBe(undefined);
	expect(tagsField.fieldErrors).toEqual({});
	expect(tagsField.ariaInvalid).toBe(undefined);
	expect(tagsField.ariaDescribedBy).toBe(undefined);

	// Test mixed parent and child field errors
	context.state = updateState(
		context.state,
		createAction({
			type: 'client',
			entries: [
				['username', 'test-user'],
				['profile.address.city', '25'],
			],
			error: {
				fieldErrors: {
					username: ['Username taken'],
					'profile.address': ['Address is incomplete'],
					'profile.address.city': ['City is required'],
				},
			},
		}),
	);

	const profileField = getField(context, {
		form: getFormMetadata(context),
		name: 'profile',
		extendFieldMetadata: (metadata) => {
			return {
				get allErrors() {
					return (metadata.errors ?? []).concat(
						Object.values(metadata.fieldErrors).flat(),
					);
				},
			};
		},
	});

	// Profile field should be invalid due to child field error, even though it has no direct error
	expect(profileField.valid).toBe(false);
	expect(profileField.errors).toBe(undefined); // No direct error on profile
	expect(profileField.fieldErrors).toEqual({
		address: ['Address is incomplete'],
		'address.city': ['City is required'],
	});

	// Test methods exist
	expect(typeof usernameField.getFieldset).toBe('function');
	expect(typeof usernameField.getFieldList).toBe('function');

	// Test custom metadata
	expect(profileField.allErrors).toEqual([
		'Address is incomplete',
		'City is required',
	]);
});

test('getFieldset', () => {
	const context = createContext({
		state: initializeState({
			defaultValue: {
				profile: {
					name: 'John',
					email: 'john@example.com',
					nested: {
						value: 'deep',
					},
				},
			},
		}),
		serialize: (value) => String(value),
	});

	const fieldset = getFieldset(context, {
		form: getFormMetadata(context),
		name: 'profile',
	});

	// Test dynamic property access via Proxy
	const nameField = fieldset.name!;
	expect(nameField.name).toBe('profile.name');
	expect(nameField.defaultValue).toBe('John');
	expect(nameField.id).toBe('test-id-field-profile.name');

	const emailField = fieldset.email!;
	expect(emailField.name).toBe('profile.email');
	expect(emailField.defaultValue).toBe('john@example.com');

	// Test nested access
	const nestedFieldset = fieldset.nested!;
	expect(nestedFieldset.name).toBe('profile.nested');
	const deepField = (nestedFieldset.getFieldset() as any).value;
	expect(deepField.name).toBe('profile.nested.value');
	expect(deepField.defaultValue).toBe('deep');

	// Test root fieldset (no name)
	const rootFieldset = getFieldset(context, { form: getFormMetadata(context) });
	const profileField = rootFieldset.profile!;
	expect(profileField.name).toBe('profile');
});

test('getFieldset reuses field metadata only within the same fieldset', () => {
	const extendFieldMetadata = vi.fn(() => ({ label: 'Label' }));
	const context = createContext({ constraint: { title: { minLength: 3 } } });
	const fields = getFieldset(context, {
		form: getFormMetadata(context),
		extendFieldMetadata,
	});

	expect(extendFieldMetadata).not.toHaveBeenCalled();
	const title = fields.title!;
	expect(title.minLength).toBe(3);
	expect(fields.title).toBe(title);
	expect(extendFieldMetadata).toHaveBeenCalledTimes(1);
	expect(fields.description).not.toBe(title);
	expect(extendFieldMetadata).toHaveBeenCalledTimes(2);
	expect(Object.keys(fields)).toEqual([]);

	const nextContext = { ...context, constraint: { title: { minLength: 5 } } };
	const next = getFieldset(nextContext, {
		form: getFormMetadata(nextContext),
		extendFieldMetadata,
	});
	expect(next.title).not.toBe(title);
	expect(next.title!.minLength).toBe(5);
	expect(extendFieldMetadata).toHaveBeenCalledTimes(3);
});

test('getFieldList', () => {
	const context = createContext({
		state: initializeState({
			defaultValue: {
				tags: ['react', 'typescript', 'testing'],
				users: [
					{ name: 'John', age: 25 },
					{ name: 'Jane', age: 30 },
				],
			},
		}),
		serialize: (value) => String(value),
	});

	// Mock list keys
	context.state.listKeys = {
		tags: ['key1', 'key2', 'key3'],
		users: ['user1', 'user2'],
	};

	// Test simple array
	const tagFields = getFieldList(context, {
		form: getFormMetadata(context),
		name: 'tags',
	});

	expect(tagFields).toHaveLength(3);
	expect(tagFields[0]?.name).toBe('tags[0]');
	expect(tagFields[0]?.key).toBe('key1');
	expect(tagFields[0]?.defaultValue).toBe('react');
	expect(tagFields[1]?.name).toBe('tags[1]');
	expect(tagFields[1]?.key).toBe('key2');
	expect(tagFields[1]?.defaultValue).toBe('typescript');

	// Test object array
	const userFields = getFieldList(context, {
		form: getFormMetadata(context),
		name: 'users',
	});

	expect(userFields).toHaveLength(2);
	expect(userFields[0]?.name).toBe('users[0]');
	expect(userFields[0]?.key).toBe('user1');
	expect(userFields[1]?.name).toBe('users[1]');
	expect(userFields[1]?.key).toBe('user2');

	// Test accessing nested fields in object array
	const firstUserFieldset = userFields[0]?.getFieldset();
	expect(firstUserFieldset?.name?.name).toBe('users[0].name');
	expect(firstUserFieldset?.name?.defaultValue).toBe('John');
	expect(firstUserFieldset?.age?.name).toBe('users[0].age');
	expect(firstUserFieldset?.age?.defaultValue).toBe('25');
});

test('repeated validation preserves form state when custom state is unchanged', () => {
	const handleResult = vi.fn((state: { count: number }) => state);
	const counter = defineCustomState({
		initialize: () => ({ count: 0 }),
		handleResult,
	});

	const cases: Array<Record<string, typeof counter>> = [{}, { counter }];
	for (const customStateHandlers of cases) {
		const action = createAction({
			type: 'client',
			entries: [
				['title', 'Example'],
				[
					DEFAULT_INTENT_NAME,
					serializeIntent({ type: 'validate', args: ['title'] }),
				],
			],
			error: null,
			customStateHandlers,
		});
		const state = updateState(initializeState({ customStateHandlers }), action);

		expect(updateState(state, action)).toBe(state);
	}

	expect(handleResult).toHaveBeenCalledTimes(2);
});

test.each([
	[0, -0],
	[NaN, NaN],
])('custom state preserves numeric updates from %s to %s', (before, after) => {
	const handlers = {
		value: defineCustomState<number>({
			initialize: () => before,
			handleIntent: () => after,
		}),
	};
	const action = createAction({ type: 'client', entries: [] });
	const initial = initializeCustomState({ handlers });
	const next = updateCustomState(initial, action, { handlers });

	expect(next.value).toBe(after);
	expect(updateCustomState(next, action, { handlers })).toBe(next);
});

test('custom state preserves an own __proto__ key on update', () => {
	const handlers = {
		['__proto__']: defineCustomState<number>({
			initialize: () => 0,
			handleIntent: (value) => value + 1,
		}),
	};
	const action = createAction({ type: 'client', entries: [] });
	const initial = initializeCustomState({ handlers });
	const next = updateCustomState(initial, action, { handlers });

	expect(Object.hasOwn(next, '__proto__')).toBe(true);
	expect(next['__proto__']).toBe(1);
});

test('custom state', () => {
	// Test initialization
	const customState = initializeCustomState({
		handlers: {
			wizard: defineCustomState({
				initialize() {
					return { step: 0 };
				},
				handleIntent(state) {
					return state;
				},
			}),
			summary: defineCustomState({
				initialize() {
					return { dismissed: false };
				},
				handleIntent(state) {
					return state;
				},
			}),
		},
	});

	expect(customState).toEqual({
		wizard: { step: 0 },
		summary: { dismissed: false },
	});

	// Test reset handling
	const initializePreserved = vi.fn(() => 0);
	const initializeReinitialized = vi.fn(() => 0);
	const resetCustomized = vi.fn();
	const handleCustomizedIntent = vi.fn((state: number) => state + 10);
	const handleCustomizedResult = vi.fn((state: number) => state + 100);
	const resetHandlers = {
		preserved: defineCustomState({
			initialize: initializePreserved,
			reset: false,
		}),
		reinitialized: defineCustomState({
			initialize: initializeReinitialized,
			reset: true,
		}),
		customized: defineCustomState({
			initialize() {
				return 0;
			},
			reset(state, { result }) {
				resetCustomized(state, result);
				return result?.error === null ? state + 1 : state;
			},
			handleIntent: handleCustomizedIntent,
			handleResult: handleCustomizedResult,
		}),
	};
	const initialResetState = initializeCustomState({ handlers: resetHandlers });

	const lifecycleResetState = initializeCustomState({
		handlers: resetHandlers,
		currentState: initialResetState,
	});

	expect(lifecycleResetState).toEqual({
		preserved: 0,
		reinitialized: 0,
		customized: 0,
	});
	expect(initializePreserved).toHaveBeenCalledOnce();
	expect(initializeReinitialized).toHaveBeenCalledTimes(2);
	expect(resetCustomized).toHaveBeenCalledWith(0, undefined);

	const formState = initializeState({
		customStateHandlers: resetHandlers,
	});
	const resetAction = createAction({
		type: 'client',
		entries: [['title', 'Example']],
		reset: true,
		targetValue: { title: 'Reset title' },
		error: null,
		customStateHandlers: resetHandlers,
		lastCustomState: formState.customState,
	});
	expect(
		initializeCustomState({
			handlers: resetHandlers,
			currentState: lifecycleResetState,
			result: resetAction.result,
		}),
	).toEqual({ preserved: 0, reinitialized: 0, customized: 1 });
	expect(resetCustomized).toHaveBeenLastCalledWith(0, resetAction.result);

	const resetState = updateState(formState, resetAction);

	expect(resetState.defaultValue).toEqual({ title: 'Reset title' });
	expect(resetState.customState).toEqual({
		preserved: 0,
		reinitialized: 0,
		customized: 1,
	});
	expect(handleCustomizedIntent).not.toHaveBeenCalled();
	expect(handleCustomizedResult).not.toHaveBeenCalled();

	// Test custom state handler collisions
	const slice = defineCustomState({
		initialize() {
			return 0;
		},
	});

	expect(
		mergeCustomStateHandlers({ global: slice }, { toString: slice }).toString,
	).toBe(slice);
	expect(() =>
		mergeCustomStateHandlers({ duplicate: slice }, { duplicate: slice }),
	).toThrow('Duplicate custom state key "duplicate"');

	// Test pending and explicit results
	const handleResult = vi.fn((state: number) => state + 1);
	const resultHandlers = {
		resultCount: defineCustomState({
			initialize() {
				return 0;
			},
			handleResult,
		}),
	};
	const initialResultState = initializeCustomState({
		handlers: resultHandlers,
	});
	const pendingResultState = updateCustomState(
		initialResultState,
		createAction({ type: 'client', entries: [] }),
		{ handlers: resultHandlers },
	);

	expect(pendingResultState).toEqual({ resultCount: 0 });
	expect(handleResult).not.toHaveBeenCalled();

	const resultState = updateCustomState(
		initialResultState,
		createAction({ type: 'client:async', entries: [], error: null }),
		{ handlers: resultHandlers },
	);

	expect(resultState).toEqual({ resultCount: 1 });
	expect(handleResult).toHaveBeenCalledOnce();

	// Test action phases
	const handlers = {
		submitCount: defineCustomState({
			initialize() {
				return 0;
			},
			handleIntent(state, ctx) {
				if (ctx.intent.type === 'submit') {
					return state + 1;
				}

				return state;
			},
		}),
		failedSubmitCount: defineCustomState({
			initialize() {
				return 0;
			},
			handleResult(state, ctx) {
				if (ctx.intent.type === 'submit' && ctx.result.error) {
					return state + 1;
				}

				return state;
			},
		}),
		summary: defineCustomState({
			initialize() {
				return { dismissed: false };
			},
			handleIntent(state) {
				return state;
			},
		}),
		status: defineCustomState<'idle' | 'submitted' | 'success' | 'error'>({
			initialize() {
				return 'idle';
			},
			handleIntent(state, ctx) {
				if (ctx.intent.type === 'submit') {
					return 'submitted';
				}

				return state;
			},
			handleResult(state, ctx) {
				if (ctx.intent.type !== 'submit') {
					return state;
				}

				if (ctx.result.error) {
					return 'error';
				}

				if (ctx.phase === 'server' && ctx.result.error === null) {
					return 'success';
				}

				return state;
			},
		}),
		step: defineCustomState({
			initialize() {
				return 0;
			},
			handleResult(state, ctx) {
				if (
					ctx.intent.type === 'submit' &&
					ctx.phase === 'client' &&
					ctx.result.error === null
				) {
					return state + 1;
				}

				return state;
			},
		}),
	};
	const initialState = {
		submitCount: 0,
		failedSubmitCount: 0,
		summary: { dismissed: false },
		status: 'idle' as const,
		step: 0,
	};

	const pendingState = updateCustomState(
		initialState,
		createAction({
			type: 'client',
			entries: [['title', 'Example']],
		}),
		{
			handlers,
		},
	);

	expect(pendingState).toEqual({
		submitCount: 1,
		failedSubmitCount: 0,
		summary: { dismissed: false },
		status: 'submitted',
		step: 0,
	});
	expect(pendingState.summary).toBe(initialState.summary);
	expect(initialState.submitCount).toBe(0);

	const asyncPassState = updateCustomState(
		pendingState,
		createAction({
			type: 'client:async',
			entries: [['title', 'Example']],
			error: null,
		}),
		{
			handlers,
		},
	);

	expect(asyncPassState).toEqual({
		submitCount: 1,
		failedSubmitCount: 0,
		summary: { dismissed: false },
		status: 'submitted',
		step: 1,
	});

	const serverPassState = updateCustomState(
		asyncPassState,
		createAction({
			type: 'server',
			entries: [['title', 'Example']],
			error: null,
		}),
		{
			handlers,
		},
	);

	expect(serverPassState).toEqual({
		submitCount: 1,
		failedSubmitCount: 0,
		summary: { dismissed: false },
		status: 'success',
		step: 1,
	});

	const failureState = updateCustomState(
		initialState,
		createAction({
			type: 'client',
			entries: [['title', '']],
			error: {
				fieldErrors: {
					title: ['Required'],
				},
			},
		}),
		{
			handlers,
		},
	);

	expect(failureState).toEqual({
		submitCount: 1,
		failedSubmitCount: 1,
		summary: { dismissed: false },
		status: 'error',
		step: 0,
	});

	const ssrState = updateCustomState(
		initialState,
		createAction({
			type: 'initialize',
			entries: [['title', 'Example']],
			error: null,
		}),
		{
			handlers,
		},
	);

	expect(ssrState).toEqual({
		submitCount: 1,
		failedSubmitCount: 0,
		summary: { dismissed: false },
		status: 'success',
		step: 0,
	});

	const nextState2 = initializeCustomState({
		handlers,
		currentState: serverPassState,
	});

	expect(nextState2).toEqual({
		submitCount: 0,
		failedSubmitCount: 0,
		summary: { dismissed: false },
		status: 'idle',
		step: 0,
	});
});
