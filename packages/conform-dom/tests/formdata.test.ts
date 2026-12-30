import { describe, it, expect, test } from 'vitest';
import {
	getPathValue,
	setPathValue,
	getRelativePath,
	parsePath,
	formatPath,
	appendPath,
	isDirty,
	isPathPrefix,
	getParentPaths,
	parseSubmission,
	report,
	DEFAULT_INTENT_NAME,
	MAX_NAME_LENGTH,
	MAX_PATH_DEPTH,
	checkValuePaths,
	defaultSerialize,
	createFormData as createFormDataFromValue,
	createSearchParams,
	getFieldValue,
	normalizeFormError,
	checkMissingItems,
	ParseError,
	isParseError,
} from '../formdata';

function createFormData(
	entries: Array<[string, FormDataEntryValue]>,
): FormData {
	const formData = new FormData();

	for (const [name, value] of entries) {
		formData.append(name, value);
	}

	return formData;
}

test('parsePath', () => {
	expect(parsePath(undefined)).toEqual([]);
	expect(parsePath('')).toEqual([]);
	expect(parsePath('title')).toEqual(['title']);
	expect(parsePath('123')).toEqual(['123']);
	expect(parsePath('amount.currency')).toEqual(['amount', 'currency']);
	expect(parsePath('[0]')).toEqual([0]);
	expect(parsePath('tasks[0]')).toEqual(['tasks', 0]);
	expect(parsePath('tasks[1].completed')).toEqual(['tasks', 1, 'completed']);
	expect(parsePath('multiple[0][1][2]')).toEqual(['multiple', 0, 1, 2]);
	expect(parsePath('books[0].chapters[1]')).toEqual([
		'books',
		0,
		'chapters',
		1,
	]);
	expect(parsePath('[].array[].prop')).toEqual(['', 'array', '', 'prop']);
	expect(() => parsePath('a.b..c...d')).toThrow(
		'Invalid path syntax at position 3 in "a.b..c...d"',
	);
	expect(() => parsePath('.')).toThrow(
		'Invalid path syntax at position 0 in "."',
	);
	expect(() => parsePath('a[b]')).toThrow(
		'Invalid path syntax at position 1 in "a[b]"',
	);
	expect(() => parsePath('[a.b]')).toThrow(
		'Invalid path syntax at position 0 in "[a.b]"',
	);
	expect(() => parsePath('a[b].b')).toThrow(
		'Invalid path syntax at position 1 in "a[b].b"',
	);
	expect(() => parsePath('a[[]]')).toThrow(
		'Invalid path syntax at position 1 in "a[[]]"',
	);
	expect(parsePath(Array(MAX_PATH_DEPTH).fill('a').join('.'))).toHaveLength(
		MAX_PATH_DEPTH,
	);
	expect(() =>
		parsePath(
			Array(MAX_PATH_DEPTH + 1)
				.fill('a')
				.join('.'),
		),
	).toThrow(
		`Invalid path: exceeds the maximum depth of ${MAX_PATH_DEPTH} segments`,
	);
	expect(() => parsePath(`a${'[0]'.repeat(MAX_PATH_DEPTH)}`)).toThrow(
		`Invalid path: exceeds the maximum depth of ${MAX_PATH_DEPTH} segments`,
	);
	expect(parsePath('a'.repeat(MAX_NAME_LENGTH))).toEqual([
		'a'.repeat(MAX_NAME_LENGTH),
	]);
	expect(() => parsePath('a'.repeat(MAX_NAME_LENGTH + 1))).toThrow(
		`Invalid path: exceeds the maximum length of ${MAX_NAME_LENGTH} characters`,
	);
});

test('checkValuePaths', () => {
	const nest = (depth: number) =>
		Array.from({ length: depth }).reduce<unknown>(
			(value) => ({ a: [value] }),
			'value',
		);
	const error = `Invalid value: exceeds the maximum depth of ${MAX_PATH_DEPTH}`;

	expect(() => checkValuePaths('value')).not.toThrow();
	expect(() => checkValuePaths(nest(MAX_PATH_DEPTH / 2))).not.toThrow();
	expect(() => checkValuePaths(nest(MAX_PATH_DEPTH / 2 + 1))).toThrow(error);
	// Deep enough to overflow the call stack if it was walked recursively
	expect(() => checkValuePaths(nest(10_000))).toThrow(error);

	const key = (length: number) => 'a'.repeat(length);
	const lengthError = `Invalid value: exceeds the maximum length of ${MAX_NAME_LENGTH}`;

	expect(() => checkValuePaths({ [key(MAX_NAME_LENGTH)]: 'x' })).not.toThrow();
	expect(() => checkValuePaths({ [key(MAX_NAME_LENGTH + 1)]: 'x' })).toThrow(
		lengthError,
	);
	// Counted along the path like a field name, e.g. `a.aaa` or `aaa[0]`
	expect(() =>
		checkValuePaths({ a: { [key(MAX_NAME_LENGTH - 2)]: 'x' } }),
	).not.toThrow();
	expect(() =>
		checkValuePaths({ a: { [key(MAX_NAME_LENGTH - 1)]: 'x' } }),
	).toThrow(lengthError);
	expect(() =>
		checkValuePaths({ [key(MAX_NAME_LENGTH - 3)]: ['x'] }),
	).not.toThrow();
	expect(() => checkValuePaths({ [key(MAX_NAME_LENGTH - 2)]: ['x'] })).toThrow(
		lengthError,
	);
	// `__proto__` can't be a field name, though JSON keeps it as a key
	expect(() =>
		checkValuePaths(JSON.parse('{"items":[{"__proto__":1}]}')),
	).toThrow('Invalid value: "__proto__" is not a valid key');
});

test('formatPath', () => {
	expect(formatPath([])).toEqual('');
	expect(formatPath([0])).toEqual('[0]');
	expect(formatPath(['title'])).toEqual('title');
	expect(formatPath(['amount', 'currency'])).toEqual('amount.currency');
	expect(formatPath(['tasks', 0])).toEqual('tasks[0]');
	expect(formatPath(['tasks', 1, 'completed'])).toEqual('tasks[1].completed');
	expect(formatPath([''])).toEqual('[]');
	expect(formatPath(['array', ''])).toEqual('array[]');
	expect(formatPath(['a', 'b', 2, 'c', '', 'd'])).toEqual('a.b[2].c[].d');
	expect(formatPath(['', '', ''])).toEqual('[][][]');
});

test('appendPath', () => {
	expect(appendPath('', undefined)).toBe('');
	expect(appendPath('tasks', undefined)).toBe('tasks');

	expect(appendPath(undefined, undefined)).toBe('');
	expect(appendPath('', '')).toBe('[]');
	expect(appendPath(undefined, '')).toBe('[]');
	expect(appendPath('tasks', '')).toBe('tasks[]');

	expect(appendPath('', 0)).toBe('[0]');
	expect(appendPath(undefined, 0)).toBe('[0]');
	expect(appendPath('tasks', 0)).toBe('tasks[0]');

	expect(appendPath('', 'foo')).toBe('foo');
	expect(appendPath(undefined, 'foo')).toBe('foo');
	expect(appendPath('tasks', 'content')).toBe('tasks.content');
});

test('isPathPrefix', () => {
	expect(isPathPrefix('', '')).toBe(true);
	expect(isPathPrefix('address', '')).toBe(true);
	expect(isPathPrefix('address', 'address')).toBe(true);
	expect(isPathPrefix('address', 'address.city')).toBe(false);
	expect(isPathPrefix('address.city', '')).toBe(true);
	expect(isPathPrefix('address.city', 'address')).toBe(true);
	expect(isPathPrefix('address.city', 'address.city')).toBe(true);
	expect(isPathPrefix('address.city', 'address.street')).toBe(false);
	expect(isPathPrefix('address.city.zipcode', '')).toBe(true);
	expect(isPathPrefix('address.city.zipcode', 'address.city')).toBe(true);
	expect(isPathPrefix('tasks[0]', '')).toBe(true);
	expect(isPathPrefix('tasks[0]', 'tasks')).toBe(true);
	expect(isPathPrefix('tasks[0]', 'tasks[0]')).toBe(true);
	expect(isPathPrefix('tasks[0]', 'tasks[1]')).toBe(false);
	expect(isPathPrefix('tasks[0].content', '')).toBe(true);
	expect(isPathPrefix('tasks[0].content', 'tasks')).toBe(true);
	expect(isPathPrefix('tasks[0].content', 'tasks[0]')).toBe(true);
	expect(isPathPrefix('tasks[0].content', 'tasks[0].content')).toBe(true);
	expect(isPathPrefix('tasks[0].content', 'tasks[1].content')).toBe(false);
	expect(isPathPrefix('tasks[0].content', 'tasks[0].completed')).toBe(false);
	expect(isPathPrefix('tasks', 'task')).toBe(false);
	expect(isPathPrefix('tasks[10]', 'tasks[1]')).toBe(false);
	expect(isPathPrefix('tasks[].content', 'tasks[]')).toBe(true);
	expect(isPathPrefix('[0].content', '[0]')).toBe(true);
	expect(isPathPrefix('', 'tasks')).toBe(false);
});

test('getParentPaths', () => {
	expect(getParentPaths('')).toEqual([]);
	expect(getParentPaths('tasks')).toEqual(['']);
	expect(getParentPaths('tasks[0]')).toEqual(['tasks', '']);
	expect(getParentPaths('tasks[0].content')).toEqual(['tasks[0]', 'tasks', '']);
	expect(getParentPaths('tasks[]')).toEqual(['tasks', '']);
	expect(getParentPaths('[0].content')).toEqual(['[0]', '']);
	expect(getParentPaths('[0]')).toEqual(['']);
	// No field name is nested deeper than the maximum depth
	expect(getParentPaths(`a${'.a'.repeat(MAX_PATH_DEPTH)}`)).toEqual(
		Array.from(
			{ length: MAX_PATH_DEPTH },
			(_, index) => `a${'.a'.repeat(MAX_PATH_DEPTH - index - 1)}`,
		),
	);
});

test('getRelativePath', () => {
	expect(getRelativePath('foo.bar[0].qux', [])).toEqual([
		'foo',
		'bar',
		0,
		'qux',
	]);
	expect(getRelativePath('foo.bar[0].qux', ['foo'])).toEqual(['bar', 0, 'qux']);
	expect(getRelativePath('foo.bar[0].qux', ['foo', 'bar'])).toEqual([0, 'qux']);
	expect(getRelativePath('foo.bar[0].qux', ['foo', 'bar', 0])).toEqual(['qux']);
	expect(getRelativePath('foo.bar[0].qux', ['foo', 'bar', 0, 'qux'])).toEqual(
		[],
	);
	expect(getRelativePath('foo.bar[0].qux', ['foo', 'bar', 1])).toEqual(null);
	expect(getRelativePath('foo.bar[0].qux', ['bar'])).toEqual(null);
	expect(getRelativePath('foo.bar[0].qux', ['qux'])).toEqual(null);
	expect(getRelativePath('foo.bar[0].qux', ['bar', 0, 'qux'])).toEqual(null);
	expect(getRelativePath('', ['foo'])).toEqual(null);
	expect(getRelativePath('', [])).toEqual([]);
});

test('getPathValue', () => {
	const target = {
		foo: {
			bar: [
				{
					baz: 'qux',
				},
				{
					baz: 'quux',
				},
			],
		},
	};

	expect(getPathValue(target, '')).toBe(target);
	expect(getPathValue(target, 'foo')).toBe(target.foo);
	expect(getPathValue(target, ['foo', 'bar'])).toBe(target.foo.bar);
	expect(getPathValue(target, 'foo.bar[0]')).toBe(target.foo.bar[0]);
	expect(getPathValue(target, ['foo', 'bar', 1])).toBe(target.foo.bar[1]);
	expect(getPathValue(target, 'foo.bar[0].baz')).toBe(target.foo.bar[0]?.baz);
	expect(getPathValue(target, ['foo', 'bar', 1, 'baz'])).toBe(
		target.foo.bar[1]?.baz,
	);
	expect(getPathValue(target, 'foo.bar[2]')).toBe(undefined);
	expect(getPathValue(target, 'test')).toBe(undefined);
	expect(getPathValue(target, 'any')).toBe(undefined);
	expect(getPathValue(target, ['bar'])).toBe(undefined);
	expect(getPathValue(target, 'baz')).toBe(undefined);
	expect(getPathValue(target, ['bar', 0, 'baz'])).toBe(undefined);

	expect(() => getPathValue(target, 'foo.bar[]')).toThrowError();
});

test('checkMissingItems', () => {
	const tasks: string[] = [];
	const items: string[] = [];

	tasks[0] = 'a';
	tasks[2] = 'c';
	items[100000000] = 'x';

	expect(() => checkMissingItems({ tasks: ['a', 'b'] })).not.toThrow();
	expect(() => checkMissingItems({ tasks })).toThrowError(
		'"tasks[1]" is missing',
	);
	expect(() => checkMissingItems({ rows: [{}, { tasks }] })).toThrowError(
		'"rows[1].tasks[1]" is missing',
	);
	expect(() => checkMissingItems({ items })).toThrowError(ParseError);
	// Objects with their own `constructor` key are checked too
	expect(() =>
		checkMissingItems({ object: { constructor: 'x', tasks } }),
	).toThrowError('"object.tasks[1]" is missing');

	// Allowed lists may skip indexes, up to their limit
	expect(() => checkMissingItems({ tasks }, { tasks: 3 })).not.toThrow();
	expect(() => checkMissingItems({ tasks }, { tasks: 2 })).toThrowError(
		'"tasks" has 3 items, but allowMissingItems allows at most 2',
	);
	expect(() => checkMissingItems({ items }, { items: 10 })).toThrowError(
		'"items" has 100000001 items',
	);
	// A list is named with [] in place of each index
	expect(() =>
		checkMissingItems({ rows: [{ tasks }, { tasks }] }, { 'rows[].tasks': 3 }),
	).not.toThrow();
	expect(() =>
		checkMissingItems({ lists: [tasks] }, { 'lists[]': 3 }),
	).not.toThrow();
	// Named keys on a list can't hide a missing item
	const named: any = ['a'];

	named[2] = 'c';
	named.x = '1';

	expect(() => checkMissingItems({ items: named })).toThrowError(
		'"items[1]" is missing',
	);
	// A list under a named key is named with a dot, not brackets
	expect(() =>
		checkMissingItems({ items: Object.assign(['a'], { foo: tasks }) }),
	).toThrowError('"items.foo[1]" is missing');
	// A limit that isn't a number allows nothing
	expect(() => checkMissingItems({ tasks }, { tasks: NaN })).toThrowError(
		'"tasks" has 3 items',
	);
	// A value that refers back to itself is only visited once
	const circular: any = { items: ['a'] };

	circular.self = circular;

	expect(() => checkMissingItems(circular)).not.toThrow();
	// Built-in object properties don't count as allowed names
	expect(() => checkMissingItems({ toString: tasks })).toThrowError(
		'"toString[1]" is missing',
	);

	// With `ignore`, invalid lists are left out instead
	// Separate copies, as spreading a list would fill in its gaps
	const copy = () => Object.assign([], tasks) as string[];
	const value = { tasks: copy(), lists: [copy(), ['b']], ok: ['a'] };

	checkMissingItems(value, {}, true);

	expect(value).toEqual({ lists: [undefined, ['b']], ok: ['a'] });
	expect(Object.keys(value)).not.toContain('tasks');

	expect(() => checkMissingItems({ tasks })).toThrowError(
		expect.objectContaining({ name: 'ParseError', code: 'MISSING_LIST_ITEM' }),
	);
});

test('isParseError', () => {
	expect(isParseError(new ParseError('INVALID_NAME', 'x'))).toBe(true);
	// Works without the class, e.g. with another copy of Conform
	expect(
		isParseError(
			Object.assign(new Error('x'), {
				name: 'ParseError',
				code: 'MISSING_LIST_ITEM',
			}),
		),
	).toBe(true);
	// Other errors that happen to be called ParseError don't match
	expect(
		isParseError(Object.assign(new Error('x'), { name: 'ParseError' })),
	).toBe(false);
	expect(isParseError(new Error('x'))).toBe(false);
	expect(isParseError(null)).toBe(false);
});

describe('setPathValue', () => {
	it('clones the target object and sets a value at a given path by default', () => {
		const target: Record<string, any> = {
			foo: {
				bar: [
					{
						baz: 'qux',
					},
				],
			},
		};

		const result = setPathValue(target, 'example', 'test');

		expect(result).not.toBe(target);
		expect(result).toEqual({
			foo: {
				bar: [
					{
						baz: 'qux',
					},
				],
			},
			example: 'test',
		});
		expect(target).toEqual({
			foo: {
				bar: [
					{
						baz: 'qux',
					},
				],
			},
		});

		const result2 = setPathValue(target, 'foo.bar[0].baz', 'new value');

		expect(result2).not.toBe(target);
		expect(result2).toEqual({
			foo: {
				bar: [
					{
						baz: 'new value',
					},
				],
			},
		});
		expect(result2.foo).not.toBe(target.foo);
		expect(result2.foo.bar).not.toBe(target.foo.bar);
		expect(result2.foo.bar[0]).not.toBe(target.foo.bar[0]);

		const result3 = setPathValue(
			target,
			['foo', 'bar', 1, 'baz'],
			'another value',
		);

		expect(result3).not.toBe(target);
		expect(result3).toEqual({
			foo: {
				bar: [
					{
						baz: 'qux',
					},
					{
						baz: 'another value',
					},
				],
			},
		});

		const result4 = setPathValue(target, 'foo.test', 'test value');

		expect(result4).not.toBe(target);
		expect(result4).toEqual({
			foo: {
				test: 'test value',
				bar: [
					{
						baz: 'qux',
					},
				],
			},
		});

		const result5 = setPathValue(target, 'foo.bar[0].baz.qux', 'hello world');

		expect(result5).not.toBe(target);
		expect(result5).toEqual({
			foo: {
				bar: [
					{
						baz: {
							qux: 'hello world',
						},
					},
				],
			},
		});
	});

	it('mutates the target object when the mutate option is enabled', () => {
		const target: Record<string, any> = {
			foo: {
				bar: [
					{
						baz: 'qux',
					},
				],
			},
		};

		const result = setPathValue(target, 'example', 'test', { mutate: true });

		expect(result).toBe(target);
		expect(result.example).toBe('test');
		expect(result.foo).toBe(target.foo);

		const result2 = setPathValue(target, 'foo.bar[1]', 'new value', {
			mutate: true,
		});

		expect(result2).toBe(target);
		expect(result2.foo).toBe(target.foo);
		expect(result2.foo.bar).toBe(target.foo.bar);
		expect(result2.foo.bar[0]).toBe(target.foo.bar[0]);
		expect(result2.foo.bar[1]).toBe('new value');

		const result3 = setPathValue(target, 'foo.bar[]', 'another value', {
			mutate: true,
		});

		expect(result3).toBe(target);
		expect(result3.foo).toBe(target.foo);
		expect(result3.foo.bar).toBe(target.foo.bar);
		expect(result3.foo.bar[0]).toBe(target.foo.bar[0]);
		expect(result3.foo.bar[2]).toBe('another value');

		const result4 = setPathValue(target, 'foo.bar[0].baz.qux', 'hello world', {
			mutate: true,
		});

		expect(result4).toBe(target);
		expect(result4.foo).toBe(target.foo);
		expect(result4.foo.bar).toBe(target.foo.bar);
		expect(result4.foo.bar[0]).toBe(target.foo.bar[0]);
		expect(result4.foo.bar[0].baz).toEqual({ qux: 'hello world' });
	});

	it('throws when the path is invalid unless the silent option is enabled', () => {
		const target: Record<string, any> = {
			foo: {
				bar: [
					{
						baz: 'qux',
					},
				],
			},
		};

		expect(() => setPathValue(target, '', 'test')).toThrowError();
		expect(() =>
			setPathValue(target, '', 'test', { silent: true }),
		).not.toThrowError();
		expect(() => setPathValue(target, 'foo..bar', 'test')).toThrowError();
		expect(() =>
			setPathValue(target, 'foo..bar', 'test', { silent: true }),
		).not.toThrowError();
		expect(() => setPathValue(target, 'foo.bar[].baz', 'test')).toThrowError();
		expect(() =>
			setPathValue(target, 'foo.bar[].baz', 'test', { silent: true }),
		).not.toThrowError();
	});
	it('ignores built-in members', () => {
		// A name like `toString` doesn't pick up the built-in function
		expect(setPathValue({}, 'toString', (current: unknown) => current)).toEqual(
			{ toString: undefined },
		);
	});
});

describe('parseSubmission', () => {
	it('rejects lists that skip indexes', () => {
		// Lists that don't skip indexes are fine, in any order
		expect(
			parseSubmission(
				new URLSearchParams([
					['tasks[1]', 'b'],
					['tasks[0]', 'a'],
				]),
			).payload,
		).toEqual({ tasks: ['a', 'b'] });

		expect(() =>
			parseSubmission(
				new URLSearchParams([
					['tasks[0].done', 'on'],
					['tasks[2].done', 'on'],
				]),
			),
		).toThrowError('"tasks[1]" is missing');
		expect(() =>
			parseSubmission(new URLSearchParams([['items[100000000]', 'x']])),
		).toThrowError('"items[0]" is missing');
		// Nested lists are checked too
		expect(() =>
			parseSubmission(new URLSearchParams([['rows[0].tags[1]', 'x']])),
		).toThrowError('"rows[0].tags[0]" is missing');

		// Lists can be allowed to skip indexes, up to a limit
		const formData = new URLSearchParams([
			['answers[0]', 'yes'],
			['answers[2]', 'no'],
		]);

		expect(
			parseSubmission(formData, { allowMissingItems: { answers: 3 } }).payload
				.answers,
		).toHaveLength(3);
		expect(() =>
			parseSubmission(formData, { allowMissingItems: { answers: 2 } }),
		).toThrowError('"answers" has 3 items');
		expect(() =>
			parseSubmission(new URLSearchParams([['answers[100000000]', 'x']]), {
				allowMissingItems: { answers: 10 },
			}),
		).toThrowError('"answers" has 100000001 items');
		expect(() =>
			parseSubmission(formData, { allowMissingItems: { other: 3 } }),
		).toThrowError('"answers[1]" is missing');

		// Nested lists can be named with [] for any index
		const nested = new URLSearchParams([
			['answer[0].options[0]', 'a'],
			['answer[0].options[2]', 'c'],
			['answer[1].options[1]', 'b'],
		]);

		expect(
			parseSubmission(nested, {
				allowMissingItems: { 'answer[].options': 3 },
			}).payload,
		).toHaveProperty('answer');
		expect(() =>
			parseSubmission(nested, { allowMissingItems: { answer: 3 } }),
		).toThrowError('"answer[1].options[0]" is missing');
	});

	it("leaves out fields it can't parse with ignoreInvalidFields", () => {
		const options = { ignoreInvalidFields: true };

		expect(
			parseSubmission(new URLSearchParams('q=shoes&tags[2]=x&a[=y'), options)
				.payload,
		).toEqual({ q: 'shoes' });
		// A list inside another list becomes undefined, so the outer list still has every index
		expect(
			parseSubmission(new URLSearchParams('m[0][1]=x&m[1][0]=y'), options)
				.payload,
		).toEqual({ m: [undefined, ['y']] });
		expect(
			parseSubmission(new URLSearchParams('rows[0].tags[1]=x'), options)
				.payload,
		).toEqual({ rows: [{}] });
		// A named key on a list is left out, without adding an index to the list
		for (const name of ['items.1e8[1]', 'items.07[1]']) {
			expect(
				parseSubmission(
					new URLSearchParams([
						['items[0]', 'a'],
						[name, 'x'],
					]),
					options,
				).payload.items,
			).toHaveLength(1);
		}
		// Lists allowed to skip indexes are kept while they're within their limit
		expect(
			parseSubmission(new URLSearchParams('tags[2]=x'), {
				...options,
				allowMissingItems: { tags: 3 },
			}).payload.tags,
		).toHaveLength(3);
		expect(
			parseSubmission(new URLSearchParams('tags[100000000]=x'), {
				...options,
				allowMissingItems: { tags: 3 },
			}).payload,
		).toEqual({});
		// Names longer than the maximum are left out too, with or without the option
		const longName = 'a'.repeat(MAX_NAME_LENGTH + 1);

		expect(
			parseSubmission(
				new URLSearchParams([
					[longName, 'x'],
					['q', 'shoes'],
				]),
				options,
			),
		).toMatchObject({ payload: { q: 'shoes' }, fields: ['q'] });
		expect(
			parseSubmission(new URLSearchParams([[longName, 'x']]), {
				skipEntry: (name) => name === longName,
			}).payload,
		).toEqual({});
	});

	it('throws a ParseError for malformed names', () => {
		expect(() =>
			parseSubmission(new URLSearchParams([['a[', 'x']])),
		).toThrowError(ParseError);
		expect(() =>
			parseSubmission(new URLSearchParams([['a[', 'x']])),
		).toThrowError(expect.objectContaining({ code: 'INVALID_NAME' }));
	});

	it('throws a ParseError for a name that sets a key other than an index on a list', () => {
		expect(() =>
			parseSubmission(new URLSearchParams('items[0]=a&items.map=x')),
		).toThrowError(
			expect.objectContaining({
				code: 'INVALID_NAME',
				message: 'Only items can be set on a list, but "items.map" sets "map".',
			}),
		);
		// Keys are checked at any depth, including on a list made of repeated names
		for (const query of [
			'rows[0].tags[0]=a&rows[0].tags.map=b',
			'ids=1&ids=2&ids.map=x',
		]) {
			expect(() => parseSubmission(new URLSearchParams(query))).toThrowError(
				expect.objectContaining({ code: 'INVALID_NAME' }),
			);
		}
		// An index after a dot still sets an item, empty brackets push one, and an object takes any key
		expect(
			parseSubmission(
				new URLSearchParams(
					'items[0]=a&items.1=b&items[][]=c&obj.map=x&obj[0]=y',
				),
			).payload,
		).toEqual({ items: ['a', 'b', ['c']], obj: { map: 'x', 0: 'y' } });
	});

	it('leaves out a name that sets a key other than an index on a list with ignoreInvalidFields', () => {
		const options = { ignoreInvalidFields: true };
		const formData = new URLSearchParams('items[0]=a&items.map=x');

		expect(parseSubmission(formData, options)).toEqual({
			payload: { items: ['a'] },
			fields: ['items[0]'],
			intent: null,
		});
		// Keys are checked at any depth, including on a list made of repeated names
		expect(
			parseSubmission(
				new URLSearchParams(
					'items[0]=a&items.length=0&items.01=b&items.map.x=c&rows[0].tags[0]=d&rows[0].tags.map=e&ids=1&ids=2&ids.map=f',
				),
				options,
			).payload,
		).toEqual({ items: ['a'], rows: [{ tags: ['d'] }], ids: ['1', '2'] });
		// Each entry is checked, so a key set before its parent became a list stays where it was set
		expect(
			parseSubmission(
				new URLSearchParams('items.map=x&items=y&items.map=z'),
				options,
			),
		).toEqual({
			payload: { items: [{ map: 'x' }, 'y'] },
			fields: ['items.map', 'items'],
			intent: null,
		});
		// A name rejected once is listed in fields if a later entry with it is set, but only once
		expect(
			parseSubmission(
				new URLSearchParams('a.0[0]=x&a.0.map=y&a=z&a.0.map=w'),
				options,
			),
		).toEqual({
			payload: { a: [{ 0: ['x'], map: 'w' }, 'z'] },
			fields: ['a.0[0]', 'a', 'a.0.map'],
			intent: null,
		});
		expect(
			parseSubmission(
				new URLSearchParams('a.0.map=x&a.0=y&a.0.map=z&a=w&a.0.map=v'),
				options,
			).fields,
		).toEqual(['a.0.map', 'a.0', 'a']);
		// Only own values are checked, so a built-in value isn't read
		expect(
			parseSubmission(
				new URLSearchParams('toString.caller=x&valueOf.arguments=y'),
				options,
			).payload,
		).toEqual({ toString: { caller: 'x' }, valueOf: { arguments: 'y' } });
		// The list is kept as it is, so it's still checked for missing items
		expect(
			parseSubmission(new URLSearchParams('items[1]=a&items.map=x'), options)
				.payload,
		).toEqual({});
		// An index after a dot still sets an item, and empty brackets push one
		expect(
			parseSubmission(
				new URLSearchParams('items[0]=a&items.1=b&items[][]=c'),
				options,
			).payload,
		).toEqual({ items: ['a', 'b', ['c']] });
		// On an object, any key is set, even if an index comes after it
		expect(
			parseSubmission(new URLSearchParams('items.map=x&items[0]=a'), options)
				.payload,
		).toEqual({ items: { map: 'x', 0: 'a' } });
	});

	it('parses FormData', () => {
		const emptyFile = new File([], 'example.txt');
		const emptyFile2 = new File([], 'example2.txt');

		// Empty form data
		expect(parseSubmission(createFormData([]))).toEqual({
			payload: {},
			fields: [],
			intent: null,
		});

		// Form data with nested fields
		expect(
			parseSubmission(
				createFormData([
					['email', 'hello@world.com'],
					['password', 'secret'],
					['task[0]', 'taskname0'],
					['task[1].stage[0]', 'in progress'],
					// ['task[0].stage[0]', 'in progress'],
					['intent', 'login'],
					['file', emptyFile],
					['file', emptyFile2],
					['file2', emptyFile2],
				]),
			),
		).toEqual({
			payload: {
				email: 'hello@world.com',
				password: 'secret',
				task: [
					'taskname0',
					{
						stage: ['in progress'],
					},
				],
				intent: 'login',
				file: [emptyFile, emptyFile2],
				file2: emptyFile2,
			},
			fields: [
				'email',
				'password',
				'task[0]',
				'task[1].stage[0]',
				'intent',
				'file',
				'file2',
			],
			intent: null,
		});

		// Default intentName
		expect(
			parseSubmission(
				createFormData([
					['email', 'hello@world.com'],
					['password', 'superSecret1234'],
					[DEFAULT_INTENT_NAME, 'register'],
				]),
			),
		).toEqual({
			payload: {
				email: 'hello@world.com',
				password: 'superSecret1234',
			},
			fields: ['email', 'password'],
			intent: 'register',
		});

		// Custom intentName
		expect(
			parseSubmission(
				createFormData([
					['email', 'hello@world.com'],
					['password', 'secret'],
					['intent', 'login'],
					['intent', 'update'],
				]),
				{
					intentName: 'intent',
				},
			),
		).toEqual({
			payload: {
				email: 'hello@world.com',
				password: 'secret',
			},
			fields: ['email', 'password'],
			intent: 'login',
		});

		// File intent will be ignored
		expect(
			parseSubmission(createFormData([[DEFAULT_INTENT_NAME, emptyFile]])),
		).toEqual({
			payload: {},
			fields: [],
			intent: null,
		});
	});

	it('parses URLSearchParams', () => {
		// Empty URLSearchParams
		expect(parseSubmission(new URLSearchParams())).toEqual({
			payload: {},
			fields: [],
			intent: null,
		});

		// URLSearchParams with nested fields
		expect(
			parseSubmission(
				new URLSearchParams([
					['email', 'hello@world.com'],
					['password', 'secret'],
					['task[0]', 'taskname0'],
					['task[1].stage[0]', 'in progress'],
					['intent', 'login'],
				]),
			),
		).toEqual({
			payload: {
				email: 'hello@world.com',
				password: 'secret',
				task: [
					'taskname0',
					{
						stage: ['in progress'],
					},
				],
				intent: 'login',
			},
			fields: ['email', 'password', 'task[0]', 'task[1].stage[0]', 'intent'],
			intent: null,
		});

		// Default intentName
		expect(
			parseSubmission(
				new URLSearchParams([
					['email', 'hello@world.com'],
					['password', 'superSecret1234'],
					[DEFAULT_INTENT_NAME, 'register'],
				]),
			),
		).toEqual({
			payload: {
				email: 'hello@world.com',
				password: 'superSecret1234',
			},
			fields: ['email', 'password'],
			intent: 'register',
		});

		// Custom intentName
		expect(
			parseSubmission(
				new URLSearchParams([
					['email', 'hello@world.com'],
					['password', 'secret'],
					['intent', 'login'],
					['intent', 'update'],
				]),
				{
					intentName: 'intent',
				},
			),
		).toEqual({
			payload: {
				email: 'hello@world.com',
				password: 'secret',
			},
			fields: ['email', 'password'],
			intent: 'login',
		});
	});

	it('skips form data entry based on the "skipEntry" option', () => {
		expect(
			parseSubmission(
				new URLSearchParams([
					['email', 'hello@world.com'],
					['password', 'secret'],
					['task[0]', 'taskname0'],
					['task[1].stage[0]', 'in progress'],
					['intent', 'login'],
				]),
				{
					intentName: 'intent',
					skipEntry(name) {
						return name.startsWith('task');
					},
				},
			),
		).toEqual({
			payload: {
				email: 'hello@world.com',
				password: 'secret',
			},
			fields: ['email', 'password'],
			intent: 'login',
		});
	});

	it('parses entries without scanning form data by name', () => {
		class FormDataWithoutNameLookup extends FormData {
			override get(): FormDataEntryValue | null {
				throw new Error('get should not be called');
			}

			override getAll(): FormDataEntryValue[] {
				throw new Error('getAll should not be called');
			}
		}

		const formData = new FormDataWithoutNameLookup();
		formData.append('tasks[]', 'a');
		formData.append('tasks[]', 'b');
		formData.append('title', 'Example');
		formData.append(DEFAULT_INTENT_NAME, 'save');

		expect(parseSubmission(formData)).toEqual({
			payload: {
				tasks: ['a', 'b'],
				title: 'Example',
			},
			fields: ['tasks[]', 'title'],
			intent: 'save',
		});
	});

	it('rejects field names deeper or longer than the maximum', () => {
		const maxDepthName = Array(MAX_PATH_DEPTH).fill('a').join('.');
		const submission = parseSubmission(
			createFormData([[maxDepthName, 'value']]),
		);

		expect(getPathValue(submission.payload, maxDepthName)).toBe('value');
		expect(() =>
			report(submission, { error: { formErrors: ['Invalid'] } }),
		).not.toThrow();

		const deepName = Array(MAX_PATH_DEPTH + 1)
			.fill('a')
			.join('.');
		const error = `Invalid path: exceeds the maximum depth of ${MAX_PATH_DEPTH} segments`;

		expect(() =>
			parseSubmission(createFormData([[deepName, 'value']])),
		).toThrow(error);
		expect(() =>
			parseSubmission(createFormData([[`list[].${deepName}`, 'value']])),
		).toThrow(error);
		expect(() =>
			isDirty(createFormData([[deepName, 'value']]), { defaultValue: {} }),
		).toThrow(error);
		// Deep enough to overflow the call stack when the payload is serialized
		expect(() =>
			parseSubmission(
				createFormData([[Array(10_000).fill('a').join('.'), 'value']]),
			),
		).toThrow(
			`Invalid path: exceeds the maximum length of ${MAX_NAME_LENGTH} characters`,
		);
	});

	it('preserves empty values by default', () => {
		const emptyFile = new File([], '');
		const nonEmptyFile = new File(['content'], 'example.txt');

		// Empty string values should be preserved
		expect(
			parseSubmission(
				createFormData([
					['name', ''],
					['email', 'test@example.com'],
					['description', ''],
				]),
			),
		).toEqual({
			payload: {
				name: '',
				email: 'test@example.com',
				description: '',
			},
			fields: ['name', 'email', 'description'],
			intent: null,
		});

		// Empty file values should be preserved
		expect(
			parseSubmission(
				createFormData([
					['name', 'John'],
					['avatar', emptyFile],
					['document', nonEmptyFile],
				]),
			),
		).toEqual({
			payload: {
				name: 'John',
				avatar: emptyFile,
				document: nonEmptyFile,
			},
			fields: ['name', 'avatar', 'document'],
			intent: null,
		});

		// Arrays with all empty strings should be preserved
		expect(
			parseSubmission(
				createFormData([
					['tags', ''],
					['tags', ''],
				]),
			),
		).toEqual({
			payload: {
				tags: ['', ''],
			},
			fields: ['tags'],
			intent: null,
		});

		// Complex nested structure with empty values should be preserved
		expect(
			parseSubmission(
				createFormData([
					['user.name', 'Alice'],
					['user.bio', ''],
					['metadata.created', ''],
				]),
			),
		).toEqual({
			payload: {
				user: {
					name: 'Alice',
					bio: '',
				},
				metadata: {
					created: '',
				},
			},
			fields: ['user.name', 'user.bio', 'metadata.created'],
			intent: null,
		});
	});

	it('handles array push notation with [] correctly', () => {
		// Single entry with [] notation
		expect(parseSubmission(createFormData([['todos[]', 'Buy milk']]))).toEqual({
			payload: {
				todos: ['Buy milk'],
			},
			fields: ['todos[]'],
			intent: null,
		});

		// Multiple entries with [] notation
		expect(
			parseSubmission(
				createFormData([
					['todos[]', 'Buy milk'],
					['todos[]', 'Walk the dog'],
					['todos[]', 'Write tests'],
				]),
			),
		).toEqual({
			payload: {
				todos: ['Buy milk', 'Walk the dog', 'Write tests'],
			},
			fields: ['todos[]'],
			intent: null,
		});

		// Multiple array fields with [] notation
		expect(
			parseSubmission(
				createFormData([
					['tags[]', 'javascript'],
					['tags[]', 'typescript'],
					['categories[]', 'frontend'],
					['categories[]', 'backend'],
				]),
			),
		).toEqual({
			payload: {
				tags: ['javascript', 'typescript'],
				categories: ['frontend', 'backend'],
			},
			fields: ['tags[]', 'categories[]'],
			intent: null,
		});

		// Array with primitive values using different approach
		expect(
			parseSubmission(
				createFormData([
					['numbers[]', '1'],
					['numbers[]', '2'],
					['numbers[]', '3'],
					['numbers[]', '4'],
				]),
			),
		).toEqual({
			payload: {
				numbers: ['1', '2', '3', '4'],
			},
			fields: ['numbers[]'],
			intent: null,
		});

		// Complex nested structure with mixed notation
		expect(
			parseSubmission(
				createFormData([
					['title', 'My Form'],
					['users[0].name', 'Alice'],
					['users[0].roles[]', 'admin'],
					['users[0].roles[]', 'editor'],
					['users[1].name', 'Bob'],
					['users[1].roles[]', 'viewer'],
				]),
			),
		).toEqual({
			payload: {
				title: 'My Form',
				users: [
					{
						name: 'Alice',
						roles: ['admin', 'editor'],
					},
					{
						name: 'Bob',
						roles: ['viewer'],
					},
				],
			},
			fields: [
				'title',
				'users[0].name',
				'users[0].roles[]',
				'users[1].name',
				'users[1].roles[]',
			],
			intent: null,
		});

		// File inputs with [] notation
		const file1 = new File(['content1'], 'file1.txt');
		const file2 = new File(['content2'], 'file2.txt');
		const file3 = new File(['content3'], 'file3.txt');

		expect(
			parseSubmission(
				createFormData([
					['attachments[]', file1],
					['attachments[]', file2],
					['attachments[]', file3],
				]),
			),
		).toEqual({
			payload: {
				attachments: [file1, file2, file3],
			},
			fields: ['attachments[]'],
			intent: null,
		});

		// Empty array field (no entries)
		expect(
			parseSubmission(
				createFormData([
					['name', 'Test'],
					['description', 'Description'],
				]),
			),
		).toEqual({
			payload: {
				name: 'Test',
				description: 'Description',
			},
			fields: ['name', 'description'],
			intent: null,
		});
	});
	it('ignores built-in members', () => {
		expect(
			parseSubmission(new URLSearchParams('toString=x&valueOf=y')).payload,
		).toEqual({ toString: 'x', valueOf: 'y' });
	});
});

describe('report', () => {
	it('creates a basic submission result with default options', () => {
		const submission = {
			payload: { name: 'John', email: 'john@example.com' },
			fields: ['name', 'email'],
			intent: null,
		};
		const result = report(submission);

		expect(result).toEqual({
			submission: {
				payload: { name: 'John', email: 'john@example.com' },
				fields: ['name', 'email'],
				intent: null,
			},
			targetValue: undefined,
			reset: undefined,
			error: undefined,
		});
	});

	it('supports resetting form state', () => {
		const submission = {
			payload: { name: 'John', email: 'john@example.com' },
			fields: ['name', 'email'],
			intent: null,
		};
		const result = report(submission, {
			reset: true,
		});

		expect(result).toEqual({
			submission,
			reset: true,
			targetValue: undefined,
			error: undefined,
		});
	});

	it('handles form errors', () => {
		const submission = {
			payload: { name: '', email: 'invalid' },
			fields: ['name', 'email'],
			intent: null,
		};
		const result = report(submission, {
			error: {
				formErrors: ['Form is invalid', 'Please check all fields'],
			},
		});

		expect(result).toEqual({
			submission,
			targetValue: undefined,
			error: {
				formErrors: ['Form is invalid', 'Please check all fields'],
				fieldErrors: {},
			},
		});

		// Test with null error
		const resultWithNull = report(submission, { error: null });
		expect(resultWithNull).toEqual({
			submission,
			targetValue: undefined,
			error: null,
		});
	});

	it('handles field errors', () => {
		const submission = {
			payload: { name: '', email: 'invalid' },
			fields: ['name', 'email'],
			intent: null,
		};

		const result = report(submission, {
			error: {
				fieldErrors: {
					name: ['Name is required'],
					email: ['Invalid email format'],
				},
			},
		});

		expect(result).toEqual({
			submission,
			targetValue: undefined,
			reset: undefined,
			error: {
				formErrors: null,
				fieldErrors: {
					name: ['Name is required'],
					email: ['Invalid email format'],
				},
			},
		});
	});

	it('handles file stripping based on keepFiles option', () => {
		const file = new File(['content'], 'test.txt', { type: 'text/plain' });
		const submission = {
			payload: { name: 'John', avatar: file, docs: [file, file] },
			fields: ['name', 'avatar', 'docs'],
			intent: null,
		};

		// Default behavior - strips files
		const defaultResult = report(submission);
		expect(defaultResult).toEqual({
			submission: {
				...submission,
				payload: { name: 'John', docs: [null, null] },
			},
			targetValue: undefined,
			error: undefined,
		});

		// keepFiles: false - explicit file stripping
		const stripResult = report(submission, { keepFiles: false });
		expect(stripResult).toEqual({
			submission: {
				...submission,
				payload: { name: 'John', docs: [null, null] },
			},
			targetValue: undefined,
			error: undefined,
		});

		// keepFiles: true - keeps files
		const keepResult = report(submission, { keepFiles: true });
		expect(keepResult).toEqual({
			submission,
			targetValue: undefined,
			error: undefined,
		});
	});

	it('supports hiding specific fields from the result', () => {
		// Test hiding fields from payload only
		const submission1 = {
			payload: {
				name: 'John',
				email: 'john@example.com',
				password: 'secret123',
			},
			fields: ['name', 'email', 'password'],
			intent: null,
		};

		const result = report(submission1, {
			hideFields: ['password'],
		});

		expect(result).toEqual({
			submission: {
				payload: {
					name: 'John',
					email: 'john@example.com',
					password: undefined,
				},
				fields: ['name', 'email', 'password'],
				intent: null,
			},
			targetValue: undefined,
			reset: undefined,
			error: undefined,
		});

		// Test hiding fields from both payload and target value
		const submission2 = {
			payload: {
				name: 'John',
				email: 'john@example.com',
				password: 'secret123',
			},
			fields: ['name', 'email', 'password'],
			intent: null,
		};

		const resultWithTargetValue = report(submission2, {
			hideFields: ['password', 'email'],
			targetValue: {
				name: 'Jane',
				email: 'jane@example.com',
				password: 'newsecret',
			},
		});

		expect(resultWithTargetValue).toEqual({
			submission: {
				payload: {
					name: 'John',
					email: undefined,
					password: undefined,
				},
				fields: ['name', 'email', 'password'],
				intent: null,
			},
			targetValue: {
				name: 'Jane',
				email: undefined,
				password: undefined,
			},
			reset: undefined,
			error: undefined,
		});

		// The submission and target value passed in are left unchanged
		const submission3 = {
			payload: {
				name: 'John',
				account: { email: 'john@example.com', password: 'secret123' },
			},
			fields: ['name', 'account.email', 'account.password'],
			intent: null,
		};
		const targetValue = {
			name: 'Jane',
			account: { email: 'jane@example.com', password: 'newsecret' },
		};

		for (const keepFiles of [false, true]) {
			const resultWithoutMutation = report(submission3, {
				keepFiles,
				hideFields: ['account.password'],
				targetValue,
			});

			expect(resultWithoutMutation.submission.payload).toEqual({
				name: 'John',
				account: { email: 'john@example.com', password: undefined },
			});
			expect(resultWithoutMutation.targetValue).toEqual({
				name: 'Jane',
				account: { email: 'jane@example.com', password: undefined },
			});
			expect(submission3.payload.account.password).toBe('secret123');
			expect(targetValue.account.password).toBe('newsecret');
		}
	});

	it('supports standard schema issues', () => {
		const submission = {
			payload: {
				name: '',
				description: '',
			},
			fields: ['name', 'description'],
			intent: null,
		};
		const result = report(submission, {
			error: {
				issues: [
					{ path: [], message: 'Form is invalid' },
					{ path: ['name'], message: 'Name is required' },
				],
			},
		});

		expect(result).toEqual({
			submission,
			targetValue: undefined,
			reset: undefined,
			error: {
				formErrors: ['Form is invalid'],
				fieldErrors: {
					name: ['Name is required'],
				},
			},
		});
	});

	it('supports explicit error payloads', () => {
		const submission = {
			payload: {
				name: '',
				email: '',
			},
			fields: ['name', 'email'],
			intent: null,
		};
		const result = report(submission, {
			error: {
				formErrors: ['Something went wrong'],
				fieldErrors: {
					name: ['Name is already taken'],
					email: ['Email is invalid'],
				},
			},
		});

		expect(result).toEqual({
			submission,
			targetValue: undefined,
			reset: undefined,
			error: {
				formErrors: ['Something went wrong'],
				fieldErrors: {
					name: ['Name is already taken'],
					email: ['Email is invalid'],
				},
			},
		});
	});

	it('supports specifying a target value', () => {
		const submission = {
			payload: { name: 'John', email: 'john@example.com' },
			fields: ['name', 'email'],
			intent: null,
		};

		// Test with different target value
		const result = report(submission, {
			targetValue: { name: 'Jane', email: 'jane@example.com' },
		});

		expect(result).toEqual({
			submission,
			targetValue: {
				name: 'Jane',
				email: 'jane@example.com',
			},
			error: undefined,
		});

		// Edge case: when target value equals payload reference, should be undefined
		const resultEqual = report(submission, {
			targetValue: submission.payload,
		});

		expect(resultEqual).toEqual({
			submission,
			targetValue: undefined,
			error: undefined,
		});

		// Test with undefined value option (should be undefined)
		const resultUndefined = report(submission);
		expect(resultUndefined).toEqual({
			submission,
			targetValue: undefined,
			error: undefined,
		});

		// Test with keepFiles and target value (should strip files from target value)
		const file = new File(['content'], 'test.txt');
		const submissionWithFile = {
			payload: { name: 'John', file },
			fields: ['name', 'file'],
			intent: null,
		};

		const resultWithFiles = report(submissionWithFile, {
			keepFiles: false,
			targetValue: { name: 'Jane', file },
		});

		expect(resultWithFiles).toEqual({
			submission: {
				...submissionWithFile,
				payload: { name: 'John' },
			},
			targetValue: {
				name: 'Jane',
			},
			error: undefined,
		});
	});
	it('formats issues at keys named like built-in members', () => {
		const submission = parseSubmission(new URLSearchParams('toString=x'));

		expect(
			report(submission, {
				error: {
					issues: [
						{ message: 'Too short', path: ['toString'] },
						{ message: 'Invalid', path: ['toString'] },
					],
				},
			}).error,
		).toEqual({
			formErrors: null,
			fieldErrors: { toString: ['Too short', 'Invalid'] },
		});
	});
});

describe('isDirty', () => {
	it('rejects lists that skip indexes', () => {
		const formData = new URLSearchParams([
			['tasks[0]', 'a'],
			['tasks[2]', 'c'],
		]);

		expect(() => isDirty(formData, { defaultValue: {} })).toThrowError(
			'"tasks[1]" is missing',
		);
		expect(
			isDirty(formData, {
				defaultValue: {},
				allowMissingItems: { tasks: 3 },
			}),
		).toBe(true);
	});

	it('returns undefined if no form data is provided', () => {
		expect(isDirty(null)).toBeUndefined();
		expect(isDirty(null, { defaultValue: { foo: 'bar' } })).toBeUndefined();
	});

	it('parse the form data and compares it with the default value', () => {
		const emptyFile = new File([], '');
		const txtFile = new File(['Hello World'], 'example.txt', {
			type: 'text/plain',
		});

		// Empty form data
		expect(isDirty(createFormData([]))).toBe(false);

		// Empty default value
		expect(
			isDirty(
				createFormData([
					['name', ''],
					['file', emptyFile],
				]),
			),
		).toBe(false);
		expect(
			isDirty(
				createFormData([
					['name', ''],
					['file', emptyFile],
				]),
				{
					defaultValue: {},
				},
			),
		).toBe(false);
		expect(
			isDirty(
				createFormData([
					['name', ''],
					['file', emptyFile],
				]),
				{
					defaultValue: {
						name: '',
						file: null,
						description: undefined,
						object: {},
						array: [],
					},
				},
			),
		).toBe(false);

		// Non empty form data with empty default value
		expect(
			isDirty(
				createFormData([
					['name', 'foobar'],
					['file', txtFile],
				]),
			),
		).toBe(true);
		expect(
			isDirty(
				createFormData([
					['name', 'foobar'],
					['file', txtFile],
				]),
				{
					defaultValue: {},
				},
			),
		).toBe(true);
		expect(
			isDirty(
				createFormData([
					['name', 'foobar'],
					['file', txtFile],
				]),
				{
					defaultValue: {
						name: '',
						file: null,
					},
				},
			),
		).toBe(true);

		// Array
		expect(
			isDirty(createFormData([['items', '']]), {
				defaultValue: { items: [''] },
			}),
		).toBe(false);
		expect(
			isDirty(createFormData([['items', 'foo']]), {
				defaultValue: { items: ['foo'] },
			}),
		).toBe(false);
		expect(
			isDirty(
				createFormData([
					['items', 'foo'],
					['items', 'bar'],
				]),
				{
					defaultValue: { items: ['foo', 'bar'] },
				},
			),
		).toBe(false);
		expect(
			isDirty(createFormData([['items', 'foo']]), {
				defaultValue: { items: [''] },
			}),
		).toBe(true);
		expect(
			isDirty(
				createFormData([
					['items', 'foo'],
					['items', 'bar'],
				]),
				{
					defaultValue: { items: ['bar'] },
				},
			),
		).toBe(true);

		// Object
		expect(
			isDirty(createFormData([['object.key', '']]), {
				defaultValue: { object: { key: '' } },
			}),
		).toBe(false);
		expect(
			isDirty(createFormData([['object.key', '']]), {
				defaultValue: { object: { key: 'bar' } },
			}),
		).toBe(true);
		expect(
			isDirty(createFormData([['object.key', 'foo']]), {
				defaultValue: { object: { key: '' } },
			}),
		).toBe(true);
	});

	it('supports custom parse options', () => {
		const emptyFile = new File([], '');
		const formData = createFormData([
			['name', ''],
			['file', emptyFile],
			['crsf-token', 'g3wb5tg645g3'],
		]);

		expect(
			isDirty(formData, {
				skipEntry(name) {
					return name === 'crsf-token';
				},
			}),
		).toBe(false);
	});

	it('supports custom serialize function before comparing the values', () => {
		// Default serializer
		expect(
			isDirty(createFormData([['checked', 'on']]), {
				defaultValue: {
					checked: true,
					unchecked: false,
				},
			}),
		).toBe(false);
		expect(
			isDirty(createFormData([['datetime', '1970-01-01T00:00:00.000']]), {
				defaultValue: {
					datetime: new Date(0),
				},
			}),
		).toBe(false);

		// Custom serializer
		expect(
			isDirty(createFormData([['datetime', '']]), {
				defaultValue: {
					datetime: new Date(0),
				},
				serialize(value, context) {
					if (value instanceof Date && value.valueOf() === 0) {
						return '';
					}

					return context.defaultSerialize(value);
				},
			}),
		).toBe(false);
		expect(
			isDirty(createFormData([['json', '{"foo":"bar"}']]), {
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
			}),
		).toBe(false);
	});

	it('supports parsed submission value', () => {
		const emptyFile = new File([], '');
		const formData = createFormData([
			['name', ''],
			['file', emptyFile],
		]);
		const submission = parseSubmission(formData);

		expect(isDirty(submission.payload)).toBe(false);
	});
});

test('serialize', () => {
	const txtFile = new File(['hello', 'world'], 'example.txt');
	const svgFile = new File(['<svg></svg>'], 'example.svg', {
		type: 'image/svg+xml',
	});

	expect(defaultSerialize('test')).toBe('test');
	expect(defaultSerialize(true)).toBe('on');
	expect(defaultSerialize(false)).toBe(null);
	expect(defaultSerialize(123)).toBe('123');
	expect(defaultSerialize(987654321n)).toBe('987654321');
	expect(defaultSerialize(new Date(12345))).toBe(
		new Date(12345).toISOString().slice(0, -1),
	);
	expect(defaultSerialize(new Map())).toBeUndefined();
	expect(defaultSerialize(new Set())).toBeUndefined();
	expect(defaultSerialize(txtFile)).toBe(txtFile);
	expect(defaultSerialize([txtFile, svgFile])).toEqual([txtFile, svgFile]);
	expect(defaultSerialize(null)).toBe(null);
	expect(defaultSerialize(undefined)).toBeUndefined();
	expect(defaultSerialize({ a: 1, b: 2, c: 3 })).toBeUndefined();
	expect(defaultSerialize(['foo', 'bar'])).toEqual(['foo', 'bar']);
	expect(defaultSerialize([{ foo: 'bar' }])).toBeUndefined();
});

describe('createFormData', () => {
	it('keeps booleans, dates and files of a parsed value', () => {
		const file = new File(['hello'], 'cv.pdf', { type: 'application/pdf' });
		const formData = createFormDataFromValue({
			name: 'John',
			includeInCv: true,
			archived: false,
			size: 0,
			views: 987654321n,
			date: new Date('2026-01-01T12:00:00.000Z'),
			file,
		});

		expect(Array.from(formData)).toEqual([
			['name', 'John'],
			['includeInCv', 'true'],
			['archived', 'false'],
			['size', '0'],
			['views', '987654321'],
			['date', '2026-01-01T12:00:00.000Z'],
			['file', expect.any(File)],
		]);
		expect(formData.get('file')).toBe(file);
	});

	it('names nested fields so that parseSubmission can read them back', () => {
		const files = [new File(['a'], 'a.txt'), new File(['b'], 'b.txt')];
		const formData = createFormDataFromValue({
			address: { city: 'Paris', geo: { lat: 1.5 } },
			tags: ['one'],
			items: [{ title: 'first', files }, { title: 'second' }],
			matrix: [[1, 2], [3]],
		});

		expect(Array.from(formData.keys())).toEqual([
			'address.city',
			'address.geo.lat',
			'tags[0]',
			'items[0].title',
			'items[0].files[0]',
			'items[0].files[1]',
			'items[1].title',
			'matrix[0][0]',
			'matrix[0][1]',
			'matrix[1][0]',
		]);
		expect(parseSubmission(formData).payload).toEqual({
			address: { city: 'Paris', geo: { lat: '1.5' } },
			tags: ['one'],
			items: [{ title: 'first', files }, { title: 'second' }],
			matrix: [['1', '2'], ['3']],
		});
	});

	it('accepts a Blob', async () => {
		const result = createFormDataFromValue({ data: new Blob(['hello']) }).get(
			'data',
		);

		expect(result).toBeInstanceOf(File);
		expect(await (result as File).text()).toBe('hello');
	});

	it('keeps empty strings but skips values that cannot be represented', () => {
		const formData = createFormDataFromValue({
			bio: '',
			none: null,
			missing: undefined,
			map: new Map([['a', 1]]),
			list: [],
			object: {},
		});

		expect(Array.from(formData)).toEqual([['bio', '']]);
	});

	it('keeps the index of the items after a skipped one', () => {
		const value = { tags: ['a', null, 'b'] };

		expect(Array.from(createFormDataFromValue(value))).toEqual([
			['tags[0]', 'a'],
			['tags[2]', 'b'],
		]);
		expect(
			parseSubmission(
				createFormDataFromValue(value, (value, { defaultSerialize }) =>
					value === null ? '' : defaultSerialize(value),
				),
			).payload,
		).toEqual({ tags: ['a', '', 'b'] });
	});

	it('supports a custom serializer', () => {
		const file = new File(['a'], 'a.txt');
		const formData = createFormDataFromValue(
			{
				active: true,
				count: 1,
				deletedAt: null,
				tags: ['a', 'b'],
				user: { password: 'secret', avatar: file },
			},
			(value, { name, defaultSerialize }) => {
				if (name === 'user.password') return undefined;
				if (name === 'tags') return JSON.stringify(value);
				if (value === null) return '';
				if (typeof value === 'boolean') return value ? '1' : '0';

				return defaultSerialize(value);
			},
		);

		expect(Array.from(formData)).toEqual([
			['active', '1'],
			['count', '1'],
			['deletedAt', ''],
			['tags', '["a","b"]'],
			['user.avatar', file],
		]);
	});
});

describe('createSearchParams', () => {
	it('returns a query string with the leading question mark', () => {
		expect(createSearchParams({ name: 'John', age: 30 })).toBe(
			'?name=John&age=30',
		);
		expect(createSearchParams({ q: 'a&b=c d' })).toBe('?q=a%26b%3Dc+d');
	});

	it('returns an empty string if there is nothing to include', () => {
		expect(createSearchParams({})).toBe('');
		expect(
			createSearchParams({
				empty: '',
				none: null,
				missing: undefined,
				list: [],
				nested: { empty: '' },
				file: new File(['a'], 'a.txt'),
			}),
		).toBe('');
	});

	it('serializes booleans, zero and dates', () => {
		const params = new URLSearchParams(
			createSearchParams({
				active: true,
				archived: false,
				page: 0,
				since: new Date('2026-01-01T12:00:00.000Z'),
			}),
		);

		expect(Array.from(params)).toEqual([
			['active', 'true'],
			['archived', 'false'],
			['page', '0'],
			['since', '2026-01-01T12:00:00.000Z'],
		]);
	});

	it('repeats the name of a list for each item', () => {
		expect(createSearchParams({ ids: [1, null, 2] })).toBe('?ids=1&ids=2');
		expect(createSearchParams({ filter: { status: ['open', 'closed'] } })).toBe(
			'?filter.status=open&filter.status=closed',
		);
	});

	it('uses the index for lists with nested objects or arrays', () => {
		const value = {
			sort: [
				{ key: 'name', order: 'asc' },
				{ key: 'age', order: 'desc' },
			],
			ranges: [
				['1', '2'],
				['3', '4'],
			],
			mixed: ['a', { b: 'c' }],
		};
		const params = new URLSearchParams(createSearchParams(value));

		expect(Array.from(params.keys())).toEqual([
			'sort[0].key',
			'sort[0].order',
			'sort[1].key',
			'sort[1].order',
			'ranges[0]',
			'ranges[0]',
			'ranges[1]',
			'ranges[1]',
			'mixed[0]',
			'mixed[1].b',
		]);
		expect(parseSubmission(params).payload).toEqual(value);
	});

	it('keeps the index of the items after a skipped one', () => {
		const value = { sort: [{ key: '' }, { key: 'name' }] };

		expect(createSearchParams(value)).toBe('?sort%5B1%5D.key=name');
		expect(
			parseSubmission(
				new URLSearchParams(
					createSearchParams(value, (value, { defaultSerialize }) =>
						value === '' ? value : defaultSerialize(value),
					),
				),
			).payload,
		).toEqual(value);
	});

	it('supports a custom serializer', () => {
		expect(
			createSearchParams(
				{
					q: '',
					active: true,
					ids: [1, 2],
					range: { from: new Date('2026-01-01T12:00:00.000Z'), to: null },
				},
				(value, { name, defaultSerialize }) => {
					if (name === 'q') return String(value);
					if (name === 'ids' && Array.isArray(value)) return value.join('-');
					if (value instanceof Date) return value.toISOString().slice(0, 10);

					return defaultSerialize(value);
				},
			),
		).toBe('?q=&active=true&ids=1-2&range.from=2026-01-01');
	});
});

describe('getFieldValue', () => {
	it('rejects lists that skip indexes', () => {
		const formData = new URLSearchParams([
			['tasks[0]', 'a'],
			['tasks[2]', 'c'],
		]);

		expect(() =>
			getFieldValue(formData, 'tasks', { array: true }),
		).toThrowError('"tasks[1]" is missing');
		expect(
			getFieldValue(formData, 'tasks', {
				array: true,
				allowMissingItems: { tasks: 3 },
			}),
		).toHaveLength(3);
	});

	test('basic value retrieval', () => {
		const formData = createFormData([
			['email', 'test@example.com'],
			['tags', 'a'],
			['tags', 'b'],
			['empty', ''],
		]);

		// Returns first value when no options specified
		expect(getFieldValue(formData, 'email')).toBe('test@example.com');
		expect(getFieldValue(formData, 'tags')).toBe('a');
		expect(getFieldValue(formData, 'empty')).toBe('');

		// Returns array with array option
		expect(getFieldValue(formData, 'tags', { array: true })).toEqual([
			'a',
			'b',
		]);
		expect(getFieldValue(formData, 'email', { array: true })).toEqual([
			'test@example.com',
		]);

		// Returns undefined for missing fields
		expect(getFieldValue(formData, 'nonexistent')).toBeUndefined();

		// Direct field access takes precedence over parsing
		const formData2 = new FormData();
		formData2.append('address.city', 'NYC');
		expect(getFieldValue(formData2, 'address.city')).toBe('NYC');
	});

	test('File objects', () => {
		const file1 = new File(['content1'], 'test1.txt');
		const file2 = new File(['content2'], 'test2.txt');
		const formData = new FormData();
		formData.append('upload', file1);
		formData.append('uploads', file1);
		formData.append('uploads', file2);

		// Single file
		expect(getFieldValue(formData, 'upload')).toBe(file1);
		expect(getFieldValue(formData, 'upload', { array: true })).toEqual([file1]);

		// Multiple files
		expect(getFieldValue(formData, 'uploads', { array: true })).toEqual([
			file1,
			file2,
		]);

		// File with wrong type throws
		expect(() => getFieldValue(formData, 'upload', { type: 'object' })).toThrow(
			'Expected field "upload" to be an object, but got File',
		);
	});

	test('structured data parsing', () => {
		const formData = createFormData([
			['address.city', 'NYC'],
			['address.zipcode', '10001'],
			['items[0]', 'a'],
			['items[1]', 'b'],
			['user.profile.name', 'John'],
			['user.profile.email', 'john@example.com'],
		]);

		// Nested object
		expect(getFieldValue(formData, 'address', { type: 'object' })).toEqual({
			city: 'NYC',
			zipcode: '10001',
		});

		// Nested value by path
		expect(getFieldValue(formData, 'address.city')).toBe('NYC');
		expect(getFieldValue(formData, 'address.zipcode')).toBe('10001');

		// Array from indexed keys
		expect(getFieldValue(formData, 'items', { array: true })).toEqual([
			'a',
			'b',
		]);

		// Deeply nested
		expect(getFieldValue(formData, 'user.profile', { type: 'object' })).toEqual(
			{ name: 'John', email: 'john@example.com' },
		);

		// Missing nested field
		expect(getFieldValue(formData, 'address.country')).toBeUndefined();
	});

	test('array of objects', () => {
		const formData = createFormData([
			['items[0].name', 'Item 1'],
			['items[0].count', '5'],
			['items[1].name', 'Item 2'],
			['items[1].count', '10'],
		]);

		expect(
			getFieldValue(formData, 'items', { type: 'object', array: true }),
		).toEqual([
			{ name: 'Item 1', count: '5' },
			{ name: 'Item 2', count: '10' },
		]);
	});

	test('type validation errors', () => {
		const formData = createFormData([
			['email', 'test@example.com'],
			['address.city', 'NYC'],
			['tags[0]', 'a'],
			['tags[1]', 'b'],
			['mixed[0].name', 'Object'],
			['mixed[1]', 'String'],
		]);

		// String accessed as object
		expect(() => getFieldValue(formData, 'email', { type: 'object' })).toThrow(
			'Expected field "email" to be an object, but got string',
		);

		expect(() =>
			getFieldValue(formData, 'address.city', { type: 'object' }),
		).toThrow('Expected field "address.city" to be an object, but got string');

		// Object accessed as array
		expect(() => getFieldValue(formData, 'address', { array: true })).toThrow(
			'Expected field "address" to be an array, but got Object',
		);

		// String array accessed as object array
		expect(() =>
			getFieldValue(formData, 'tags', { type: 'object', array: true }),
		).toThrow('Expected field "tags[0]" to be an object, but got string');

		// Mixed array with object type
		expect(() =>
			getFieldValue(formData, 'mixed', { type: 'object', array: true }),
		).toThrow('Expected field "mixed[1]" to be an object, but got string');
	});

	test('URLSearchParams support', () => {
		const params = new URLSearchParams();
		params.append('email', 'test@example.com');
		params.append('tags', 'a');
		params.append('tags', 'b');
		params.append('address.city', 'NYC');
		params.append('address.zipcode', '10001');

		expect(getFieldValue(params, 'email')).toBe('test@example.com');
		expect(getFieldValue(params, 'tags', { array: true })).toEqual(['a', 'b']);
		expect(getFieldValue(params, 'address', { type: 'object' })).toEqual({
			city: 'NYC',
			zipcode: '10001',
		});
	});

	test('optional option', () => {
		const emptyFormData = new FormData();

		// Returns undefined for missing fields without throwing
		expect(
			getFieldValue(emptyFormData, 'missing', { optional: true }),
		).toBeUndefined();
		expect(
			getFieldValue(emptyFormData, 'name', { type: 'string', optional: true }),
		).toBeUndefined();
		expect(
			getFieldValue(emptyFormData, 'address', {
				type: 'object',
				optional: true,
			}),
		).toBeUndefined();
		expect(
			getFieldValue(emptyFormData, 'tags', { array: true, optional: true }),
		).toBeUndefined();

		// Returns values when they exist
		const formData = createFormData([
			['email', 'test@example.com'],
			['address.city', 'NYC'],
			['address.zipcode', '10001'],
			['tags', 'a'],
			['tags', 'b'],
		]);

		expect(
			getFieldValue(formData, 'email', { type: 'string', optional: true }),
		).toBe('test@example.com');
		expect(
			getFieldValue(formData, 'address', { type: 'object', optional: true }),
		).toEqual({ city: 'NYC', zipcode: '10001' });
		expect(
			getFieldValue(formData, 'tags', { array: true, optional: true }),
		).toEqual(['a', 'b']);

		// Still validates type when field exists
		expect(() =>
			getFieldValue(formData, 'email', { type: 'object', optional: true }),
		).toThrow('Expected field "email" to be an object, but got string');
	});
});

test('normalizeFormError', () => {
	// Test error without messages
	expect(
		normalizeFormError({
			formErrors: [],
			fieldErrors: { email: [], password: [] },
		}),
	).toBeNull();
	expect(
		normalizeFormError({
			formErrors: null,
			fieldErrors: { email: null, password: [] },
		}),
	).toBeNull();
	expect(
		normalizeFormError({
			formErrors: null,
			fieldErrors: {},
		}),
	).toBeNull();
	expect(
		normalizeFormError({
			formErrors: '',
			fieldErrors: { email: '', password: null },
		}),
	).toBeNull();

	// Test null error
	expect(normalizeFormError(null)).toBeNull();

	// Test non-empty error
	expect(
		normalizeFormError({
			formErrors: [],
			fieldErrors: { email: null, password: ['Required'] },
		}),
	).toEqual({
		formErrors: null,
		fieldErrors: { password: ['Required'] },
	});
	expect(
		normalizeFormError({
			formErrors: { message: 'Form error' },
			fieldErrors: {},
		}),
	).toEqual({
		formErrors: { message: 'Form error' },
		fieldErrors: {},
	});
	expect(
		normalizeFormError({
			formErrors: ['Form error'],
			fieldErrors: { email: ['Required'] },
		}),
	).toEqual({
		formErrors: ['Form error'],
		fieldErrors: { email: ['Required'] },
	});
	expect(
		normalizeFormError({
			formErrors: '',
			fieldErrors: { email: '', password: 'Required' },
		}),
	).toEqual({
		formErrors: null,
		fieldErrors: { password: 'Required' },
	});
});
