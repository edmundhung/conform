import { test, expect } from 'vitest';
import {
	isUndefined,
	isString,
	isNumber,
	isOptional,
	isPayloadEqual,
	isSubmissionPayloadEqual,
	getPathArray,
	resolveDefaultValue,
	updatePathValue,
	updatePathIndex,
	normalizeValidateResult,
	resolveValidateResult,
	resolveStandardSchemaResult,
	merge,
	transformKeys,
	appendUniqueItem,
	generateUniqueKey,
} from '../future/util';
import type { FormError } from '@conform-to/dom/future';

test('isUndefined', () => {
	expect(isUndefined(undefined)).toBe(true);
	expect(isUndefined(null)).toBe(false);
	expect(isUndefined('')).toBe(false);
	expect(isUndefined(0)).toBe(false);
	expect(isUndefined(false)).toBe(false);
});

test('isString', () => {
	expect(isString('hello')).toBe(true);
	expect(isString('')).toBe(true);
	expect(isString(123)).toBe(false);
	expect(isString(null)).toBe(false);
	expect(isString(undefined)).toBe(false);
});

test('isNumber', () => {
	expect(isNumber(123)).toBe(true);
	expect(isNumber(0)).toBe(true);
	expect(isNumber(-1)).toBe(true);
	expect(isNumber(3.14)).toBe(true);
	expect(isNumber('123')).toBe(false);
	expect(isNumber(null)).toBe(false);
	expect(isNumber(undefined)).toBe(false);
});

test('isOptional', () => {
	expect(isOptional(undefined, isString)).toBe(true);
	expect(isOptional('hello', isString)).toBe(true);
	expect(isOptional(123, isString)).toBe(false);
	expect(isOptional(null, isString)).toBe(false);

	expect(isOptional(undefined, isNumber)).toBe(true);
	expect(isOptional(123, isNumber)).toBe(true);
	expect(isOptional('123', isNumber)).toBe(false);
});

test('isPayloadEqual compares single-string arrays with scalar values', () => {
	expect(isPayloadEqual({ colors: 'red' }, { colors: ['red'] })).toBe(true);
	expect(isPayloadEqual({ colors: ['red'] }, { colors: 'red' })).toBe(true);
	expect(isPayloadEqual({ colors: 'red' }, { colors: ['blue'] })).toBe(false);
	expect(isPayloadEqual({ colors: 'red' }, { colors: ['red', 'blue'] })).toBe(
		false,
	);
	expect(
		isPayloadEqual({ items: [{ name: 'A' }] }, { items: { name: 'A' } }),
	).toBe(false);
	expect(isPayloadEqual({ items: [] }, {})).toBe(false);
	expect(isPayloadEqual({ name: '' }, {})).toBe(false);
	expect(isPayloadEqual({ name: undefined }, {})).toBe(true);
});

test('isPayloadEqual visits missing array entries', () => {
	const sparse: string[] = [];
	sparse[1] = 'B';
	expect(isPayloadEqual({ items: sparse }, { items: ['A', 'B'] })).toBe(false);
	expect(isPayloadEqual({ items: ['A', 'B'] }, { items: sparse })).toBe(false);
	expect(isPayloadEqual(sparse, [undefined, 'B'])).toBe(true);
	expect(isPayloadEqual(sparse, [null, 'B'])).toBe(true);
});

test('isPayloadEqual does not treat sparse arrays as file fields', () => {
	const sparse: File[] = [];
	sparse[1] = new File(['B'], 'b.txt');
	expect(isPayloadEqual({ items: sparse }, { items: ['A', 'B'] })).toBe(false);
	expect(isPayloadEqual({ items: ['A', 'B'] }, { items: sparse })).toBe(false);
	expect(isPayloadEqual(sparse.slice(0, 1), ['A'])).toBe(false);
	expect(isPayloadEqual({ files: [sparse[1]] }, {})).toBe(true);
});

test('isSubmissionPayloadEqual ignores redacted fields without mutating either payload', () => {
	const submission = {
		payload: { name: 'A' },
		fields: ['name', 'profile.password'],
		intent: null,
	};
	const payload = { name: 'A', profile: { password: 'secret' } };
	expect(isSubmissionPayloadEqual(submission, payload)).toBe(true);
	expect(isSubmissionPayloadEqual(submission, { ...payload, name: 'B' })).toBe(
		false,
	);
	expect(
		isSubmissionPayloadEqual(submission, { ...payload, extra: 'new' }),
	).toBe(false);
	expect(submission.payload).toEqual({ name: 'A' });
	expect(payload).toEqual({ name: 'A', profile: { password: 'secret' } });
});

test('isSubmissionPayloadEqual preserves repeated fields and serialized redacted array entries', () => {
	expect(
		isSubmissionPayloadEqual(
			{
				payload: { colors: ['red', 'blue'] },
				fields: ['colors[]'],
				intent: null,
			},
			{ colors: ['red', 'blue'] },
		),
	).toBe(true);
	expect(
		isSubmissionPayloadEqual(
			{
				payload: { colors: ['red', 'blue'] },
				fields: ['colors[]'],
				intent: null,
			},
			{ colors: ['green', 'blue'] },
		),
	).toBe(false);
	expect(
		isSubmissionPayloadEqual(
			{
				payload: { values: [null, 'B'] },
				fields: ['values[0]', 'values[1]'],
				intent: null,
			},
			{ values: ['secret', 'B'] },
		),
	).toBe(true);
	expect(
		isSubmissionPayloadEqual(
			{
				payload: { values: [null, 'B'] },
				fields: ['values[1]'],
				intent: null,
			},
			{ values: ['A', 'B'] },
		),
	).toBe(false);
});

test('isSubmissionPayloadEqual tolerates fields ignored by parseSubmission', () => {
	expect(
		isSubmissionPayloadEqual(
			{ payload: {}, fields: ['ignored[].name'], intent: null },
			{},
		),
	).toBe(true);
});

test('getPathArray', () => {
	const formValue = {
		items: [1, 2, 3],
		nested: {
			list: ['a', 'b'],
		},
		empty: [],
	};

	expect(getPathArray(formValue, 'items')).toEqual([1, 2, 3]);
	expect(getPathArray(formValue, 'nested.list')).toEqual(['a', 'b']);
	expect(getPathArray(formValue, 'empty')).toEqual([]);
	expect(getPathArray(formValue, 'nonexistent')).toEqual([]);
	expect(getPathArray(null, 'items')).toEqual([]);

	// Test error case
	const invalidValue = { notArray: 'string' };
	expect(() => getPathArray(invalidValue, 'notArray')).toThrow(
		'The value of "notArray" is not an array',
	);
});

test('resolveDefaultValue', () => {
	const object = { title: 'Example' };

	expect(resolveDefaultValue(object, 'intent')).toBe(object);
	expect(
		resolveDefaultValue(
			new URLSearchParams([
				['owner', '1'],
				['owner', '2'],
				['tasks[0].content', 'First task'],
				['intent', 'save'],
			]),
			'intent',
		),
	).toEqual({
		owner: ['1', '2'],
		tasks: [{ content: 'First task' }],
	});
});

test('updatePathValue', () => {
	const data = { a: 1, b: { c: 2 } };

	// Test updating nested value
	const result1 = updatePathValue(data, 'b.c', 3);
	expect(result1).toEqual({ a: 1, b: { c: 3 } });
	expect(result1).not.toBe(data); // Should be immutable

	// Test updating root value
	const result2 = updatePathValue(data, 'a', 5);
	expect(result2).toEqual({ a: 5, b: { c: 2 } });

	// Test empty path (replace entire object)
	const newData = { x: 10, y: 20 };
	const result3 = updatePathValue(data, '', newData);
	expect(result3).toEqual(newData);

	// Test error case with empty path and non-object value
	expect(() => updatePathValue(data, '', 'string' as any)).toThrow(
		'The value must be an object',
	);
});

test('updatePathIndex', () => {
	// Test matching path with index update
	expect(
		updatePathIndex('items[0].name', 'items', (index) =>
			index < 2 ? index + 1 : index,
		),
	).toBe('items[1].name');
	expect(
		updatePathIndex('items[1].name', 'items', (index) =>
			index < 2 ? index + 1 : index,
		),
	).toBe('items[2].name');
	expect(
		updatePathIndex('items[2].name', 'items', (index) =>
			index < 2 ? index + 1 : index,
		),
	).toBe('items[2].name'); // No change

	// Test non-matching path
	expect(
		updatePathIndex('other[0].name', 'items', (index) =>
			index < 2 ? index + 1 : index,
		),
	).toBe('other[0].name');
	expect(
		updatePathIndex('items', 'items', (index) =>
			index < 2 ? index + 1 : index,
		),
	).toBe('items'); // No index

	// Test removal (null return)
	expect(
		updatePathIndex('items[1].name', 'items', (index) =>
			index === 1 ? null : index,
		),
	).toBeNull();
	expect(
		updatePathIndex('items[0].name', 'items', (index) =>
			index === 1 ? null : index,
		),
	).toBe('items[0].name');

	// Test nested list
	expect(
		updatePathIndex('form.items[0].field', 'form.items', (index) => index + 1),
	).toBe('form.items[1].field');
});

test('normalizeValidateResult', () => {
	// Test result with error property
	const resultWithError = {
		error: { formErrors: ['Error'], fieldErrors: {} },
		value: { email: 'test@example.com' },
	};
	expect(normalizeValidateResult(resultWithError)).toEqual({
		error: { formErrors: ['Error'], fieldErrors: {} },
		value: { email: 'test@example.com' },
	});

	// Test direct error result
	const directError: FormError<string[]> = {
		formErrors: ['Direct error'],
		fieldErrors: {},
	};
	expect(normalizeValidateResult(directError)).toEqual({
		error: directError,
	});

	// Test null result
	expect(normalizeValidateResult(null)).toEqual({
		error: null,
	});
});

test('resolveValidateResult', async () => {
	const unresolved = resolveValidateResult(undefined);
	expect(unresolved.syncResult).toBeUndefined();
	expect(unresolved.asyncResult).toBeUndefined();

	// Test Promise result
	const promiseResult = Promise.resolve(null);
	const resolved1 = resolveValidateResult(promiseResult);
	expect(resolved1.syncResult).toBeUndefined();
	expect(resolved1.asyncResult).toBeInstanceOf(Promise);

	// Test staged result
	const syncError: FormError<string[]> = {
		formErrors: ['Sync error'],
		fieldErrors: {},
	};
	const asyncPromise = Promise.resolve(null);
	const resolved2 = resolveValidateResult({
		result: syncError,
		pending: asyncPromise,
	});
	expect(resolved2.syncResult).toEqual({ error: syncError });
	expect(resolved2.asyncResult).toBeInstanceOf(Promise);

	// Test explicit synchronous success
	const resolvedNull = resolveValidateResult(null);
	expect(resolvedNull.syncResult).toEqual({ error: null });
	expect(resolvedNull.asyncResult).toBeUndefined();

	// Test explicit synchronous success in a staged result
	const resolvedStagedNull = resolveValidateResult({
		result: null,
		pending: Promise.resolve(null),
	});
	expect(resolvedStagedNull.syncResult).toEqual({ error: null });
	expect(resolvedStagedNull.asyncResult).toBeInstanceOf(Promise);
	await expect(resolvedStagedNull.asyncResult).resolves.toEqual({
		error: null,
	});

	// Test direct result
	const directError: FormError<string[]> = {
		formErrors: ['Direct error'],
		fieldErrors: {},
	};
	const resolved3 = resolveValidateResult(directError);
	expect(resolved3.syncResult).toEqual({ error: directError });
	expect(resolved3.asyncResult).toBeUndefined();
});

test('resolveStandardSchemaResult', () => {
	// Test success result
	const successResult = {
		value: { email: 'test@example.com' },
	};
	expect(resolveStandardSchemaResult(successResult)).toEqual({
		error: null,
		value: { email: 'test@example.com' },
	});

	// Test result with issues
	const errorResult = {
		issues: [
			{ path: [], message: 'Form is invalid' },
			{ path: ['email'], message: 'Email is required' },
			{ path: ['email'], message: 'Invalid email format' },
			{ path: ['profile', 'name'], message: 'Name is required' },
		],
	};
	expect(resolveStandardSchemaResult(errorResult)).toEqual({
		error: {
			formErrors: ['Form is invalid'],
			fieldErrors: {
				email: ['Email is required', 'Invalid email format'],
				'profile.name': ['Name is required'],
			},
		},
	});
});

test('merge', () => {
	const obj = { a: 1, b: 2, c: 3 };

	// Test no changes
	const result1 = merge(obj, {});
	expect(result1).toBe(obj); // Same reference

	// Test same values
	const result2 = merge(obj, { a: 1, b: 2 });
	expect(result2).toBe(obj); // Same reference

	// Test with changes
	const result3 = merge(obj, { b: 5, d: 4 } as any);
	expect(result3).toEqual({ a: 1, b: 5, c: 3, d: 4 });
	expect(result3).not.toBe(obj); // Different reference

	// Test updating with same object reference
	const result4 = merge(obj, obj);
	expect(result4).toBe(obj);
});

test('transformKeys', () => {
	const obj = {
		'items[0].name': 'John',
		'items[1].name': 'Jane',
		'items[2].name': 'Bob',
		other: 'value',
	};

	// Test key transformation
	const result1 = transformKeys(obj, (key) =>
		key.startsWith('items[')
			? key.replace(/\[(\d+)\]/, (_, num) => `[${parseInt(num) + 1}]`)
			: key,
	);
	expect(result1).toEqual({
		'items[1].name': 'John',
		'items[2].name': 'Jane',
		'items[3].name': 'Bob',
		other: 'value',
	});

	// Test filtering (null removal)
	const result2 = transformKeys(obj, (key) =>
		key === 'items[1].name' ? null : key,
	);
	expect(result2).toEqual({
		'items[0].name': 'John',
		'items[2].name': 'Bob',
		other: 'value',
	});
});

test('appendUniqueItem', () => {
	const list = ['a', 'b', 'c'];

	// Test adding new item
	const result1 = appendUniqueItem(list, 'd');
	expect(result1).toEqual(['a', 'b', 'c', 'd']);
	expect(result1).not.toBe(list); // Different reference

	// Test adding existing item
	const result2 = appendUniqueItem(list, 'b');
	expect(result2).toBe(list); // Same reference
	expect(result2).toEqual(['a', 'b', 'c']);

	// Test with empty list
	const result3 = appendUniqueItem([], 'first');
	expect(result3).toEqual(['first']);
});

test('generateUniqueKey', () => {
	const key1 = generateUniqueKey();
	const key2 = generateUniqueKey();

	expect(typeof key1).toBe('string');
	expect(typeof key2).toBe('string');
	expect(key1).not.toBe(key2); // Should be unique
	expect(key1.length).toBeGreaterThan(0);

	// Test that it's base36
	expect(key1).toMatch(/^[0-9a-z]+$/);
});
