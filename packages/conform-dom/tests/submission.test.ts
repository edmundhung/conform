import { expect, test } from 'vitest';
import { INTENT, parse, serializeIntent, STATE } from '../submission';
import {
	isParseError,
	MAX_NAME_LENGTH,
	MAX_PATH_DEPTH,
	ParseError,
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

test('parse()', () => {
	const successSubmission = parse(
		new URLSearchParams([
			['title', 'The cat'],
			['description', 'Once upon a time...'],
		]),
		{
			resolve(payload) {
				return { value: payload };
			},
		},
	);
	const errorSubmission = parse(
		createFormData([
			['title', ''],
			['tasks[0].content', 'Test some stuffs'],
			['tasks[0].completed', 'Yes'],
			['tasks[1].content', 'Test integration'],
		]),
		{
			resolve() {
				return { error: { title: ['Test'] } };
			},
		},
	);
	const intentSubmission = parse(
		createFormData([
			['message', 'Hello'],
			[STATE, JSON.stringify({ validated: {} })],
			[
				INTENT,
				serializeIntent({
					type: 'validate',
					payload: { name: 'message' },
				}),
			],
		]),
		{
			resolve() {
				return { error: { message: ['World'] } };
			},
		},
	);

	expect(successSubmission).toEqual({
		status: 'success',
		payload: {
			title: 'The cat',
			description: 'Once upon a time...',
		},
		value: {
			title: 'The cat',
			description: 'Once upon a time...',
		},
		reply: expect.any(Function),
	});
	expect(successSubmission.reply()).toEqual({
		status: 'success',
		initialValue: {
			title: 'The cat',
			description: 'Once upon a time...',
		},
		fields: ['title', 'description'],
	});
	expect(successSubmission.reply({ resetForm: true })).toEqual({
		initialValue: null,
	});
	expect(successSubmission.reply({ formErrors: ['example'] })).toEqual({
		status: 'error',
		initialValue: {
			title: 'The cat',
			description: 'Once upon a time...',
		},
		error: {
			'': ['example'],
		},
		fields: ['title', 'description'],
	});
	expect(
		successSubmission.reply({ fieldErrors: { description: ['invalid'] } }),
	).toEqual({
		status: 'error',
		initialValue: {
			title: 'The cat',
			description: 'Once upon a time...',
		},
		error: {
			description: ['invalid'],
		},
		fields: ['title', 'description'],
	});
	expect(successSubmission.reply({ hideFields: ['title'] })).toEqual({
		status: 'success',
		initialValue: {
			description: 'Once upon a time...',
		},
		fields: ['title', 'description'],
	});
	expect(errorSubmission).toEqual({
		status: 'error',
		payload: {
			title: '',
			tasks: [
				{ content: 'Test some stuffs', completed: 'Yes' },
				{ content: 'Test integration' },
			],
		},
		error: {
			title: ['Test'],
		},
		reply: expect.any(Function),
	});
	expect(errorSubmission.reply()).toEqual({
		status: 'error',
		initialValue: {
			tasks: [
				{ content: 'Test some stuffs', completed: 'Yes' },
				{ content: 'Test integration' },
			],
		},
		error: {
			title: ['Test'],
		},
		fields: [
			'title',
			'tasks[0].content',
			'tasks[0].completed',
			'tasks[1].content',
		],
	});
	expect(errorSubmission.reply({ resetForm: true })).toEqual({
		initialValue: null,
	});
	expect(errorSubmission.reply({ formErrors: ['example'] })).toEqual({
		status: 'error',
		initialValue: {
			tasks: [
				{ content: 'Test some stuffs', completed: 'Yes' },
				{ content: 'Test integration' },
			],
		},
		error: {
			'': ['example'],
			title: ['Test'],
		},
		fields: [
			'title',
			'tasks[0].content',
			'tasks[0].completed',
			'tasks[1].content',
		],
	});
	expect(
		errorSubmission.reply({ fieldErrors: { title: ['invalid'] } }),
	).toEqual({
		status: 'error',
		initialValue: {
			tasks: [
				{ content: 'Test some stuffs', completed: 'Yes' },
				{ content: 'Test integration' },
			],
		},
		error: {
			title: ['invalid'],
		},
		fields: [
			'title',
			'tasks[0].content',
			'tasks[0].completed',
			'tasks[1].content',
		],
	});
	expect(errorSubmission.reply({ hideFields: ['tasks'] })).toEqual({
		status: 'error',
		initialValue: {},
		error: {
			title: ['Test'],
		},
		fields: [
			'title',
			'tasks[0].content',
			'tasks[0].completed',
			'tasks[1].content',
		],
	});
	expect(intentSubmission).toEqual({
		status: undefined,
		payload: {
			message: 'Hello',
		},
		error: {
			message: ['World'],
		},
		reply: expect.any(Function),
	});
	expect(intentSubmission.reply()).toEqual({
		status: undefined,
		intent: {
			type: 'validate',
			payload: { name: 'message' },
		},
		initialValue: {
			message: 'Hello',
		},
		error: {
			message: ['World'],
		},
		fields: ['message'],
		state: {
			validated: {},
		},
	});
	expect(intentSubmission.reply({ formErrors: ['example'] })).toEqual({
		status: undefined,
		intent: {
			type: 'validate',
			payload: { name: 'message' },
		},
		initialValue: {
			message: 'Hello',
		},
		error: {
			'': ['example'],
			message: ['World'],
		},
		fields: ['message'],
		state: {
			validated: {},
		},
	});
	expect(
		intentSubmission.reply({ fieldErrors: { message: ['invalid'] } }),
	).toEqual({
		status: undefined,
		intent: {
			type: 'validate',
			payload: { name: 'message' },
		},
		initialValue: {
			message: 'Hello',
		},
		error: {
			message: ['invalid'],
		},
		fields: ['message'],
		state: {
			validated: {},
		},
	});
	expect(intentSubmission.reply({ resetForm: true })).toEqual({
		initialValue: null,
	});
	expect(intentSubmission.reply({ hideFields: ['message'] })).toEqual({
		status: undefined,
		intent: {
			type: 'validate',
			payload: { name: 'message' },
		},
		initialValue: {},
		error: {
			message: ['World'],
		},
		fields: ['message'],
		state: {
			validated: {},
		},
	});
});

test('parse() collects repeated field names into one list', () => {
	const submission = parse(
		createFormData([
			['tags', 'a'],
			['tags', 'b'],
			['tags', 'c'],
			['user.roles', 'admin'],
			['user.roles', 'editor'],
			['items[0]', 'x'],
			['items', 'y'],
			['items', 'z'],
		]),
		{
			resolve(payload) {
				return { value: payload };
			},
		},
	);

	expect(submission.payload).toEqual({
		tags: ['a', 'b', 'c'],
		user: { roles: ['admin', 'editor'] },
		items: ['x', 'y', 'z'],
	});
});

test('parse() handles many repeats of one field name in linear time', () => {
	const count = 100_000;
	const body = new URLSearchParams(Array(count).fill('tags=x').join('&'));
	const start = performance.now();
	const submission = parse(body, {
		resolve(payload) {
			return { value: payload };
		},
	});
	const duration = performance.now() - start;

	expect(submission.payload.tags).toHaveLength(count);
	// Copying the list on every repeat took over 10 seconds at this size
	expect(duration).toBeLessThan(1000);
});

test('parse() preserves empty strings in array fields', () => {
	const submission = parse(
		createFormData([
			['animals', ''],
			['animals', 'dog'],
			['animals', ''],
			['animals', 'cat'],
		]),
		{
			resolve(payload) {
				return { value: payload };
			},
		},
	);

	expect(submission.payload).toEqual({
		animals: ['', 'dog', '', 'cat'],
	});
	expect(submission).toMatchObject({
		status: 'success',
		value: {
			animals: ['', 'dog', '', 'cat'],
		},
	});
});

test('parse() rejects lists that skip indexes', () => {
	const resolve = (payload: Record<string, any>) => ({ value: payload });
	const answers: Array<[string, string]> = [
		['answers[0]', 'yes'],
		['answers[2]', 'no'],
	];
	const update = (index: number) => [
		INTENT,
		serializeIntent<string[]>({
			type: 'update',
			payload: { name: 'answers', index, value: 'x' },
		}),
	];

	expect(
		parse(
			new URLSearchParams([
				['tasks[1]', 'b'],
				['tasks[0]', 'a'],
				['tasks[a', 'invalid name is ignored'],
			]),
			{ resolve },
		).payload,
	).toEqual({ tasks: ['a', 'b'] });
	expect(() =>
		parse(new URLSearchParams([['items[100000000]', 'x']]), { resolve }),
	).toThrowError('"items[0]" is missing');
	expect(
		parse(new URLSearchParams(answers), {
			resolve,
			allowMissingItems: { answers: 5 },
		}).payload.answers,
	).toHaveLength(3);
	// Intents can make an allowed list skip indexes, up to its limit
	expect(
		parse(new URLSearchParams([...answers, update(4)]), {
			resolve,
			allowMissingItems: { answers: 5 },
		}).payload.answers,
	).toHaveLength(5);
	expect(() =>
		parse(new URLSearchParams([...answers, update(100000000)]), {
			resolve,
			allowMissingItems: { answers: 5 },
		}),
	).toThrowError('"answers" has 100000001 items');
	// Other lists can't skip indexes because of an intent
	expect(() =>
		parse(new URLSearchParams([['answers[0]', 'yes'], update(2)]), {
			resolve,
		}),
	).toThrowError('"answers[1]" is missing');
});

test('parse() ignores field names that cannot be parsed', () => {
	const longName = 'c'.repeat(MAX_NAME_LENGTH + 1);
	const submission = parse(
		createFormData([
			['title', 'Example'],
			[
				Array(MAX_PATH_DEPTH + 1)
					.fill('a')
					.join('.'),
				'value',
			],
			// Deep enough to overflow the call stack when the payload is normalized
			[Array(10_000).fill('b').join('.'), 'value'],
			[longName, 'value'],
			['items[4294967295]', 'value'],
			['items[x]', 'value'],
		]),
		{
			resolve() {
				return { error: { title: ['Invalid'] } };
			},
		},
	);

	expect(submission.payload).toEqual({ title: 'Example' });
	expect(submission.reply()).toMatchObject({
		status: 'error',
		initialValue: { title: 'Example' },
	});
	// They are left out of the fields too, as a list intent parses them again
	expect(submission.reply().fields).toEqual(['title']);
});

test('parse() rejects intent values nested deeper than the maximum depth', () => {
	const createIntent = (depth: number) =>
		`{"type":"update","payload":{"value":${'['.repeat(depth)}"x"${']'.repeat(depth)}}}`;
	const resolve = () => ({ error: {} });

	expect(() =>
		parse(createFormData([[INTENT, createIntent(MAX_PATH_DEPTH - 1)]]), {
			resolve,
		}),
	).not.toThrow();
	// Deep enough to overflow the call stack when the payload is normalized
	expect(() =>
		parse(createFormData([[INTENT, createIntent(10_000)]]), { resolve }),
	).toThrow(`Invalid value: exceeds the maximum depth of ${MAX_PATH_DEPTH}`);
	// Objects with their own `constructor` key count too
	expect(() =>
		parse(
			createFormData([
				[
					INTENT,
					`{"type":"update","payload":{"value":${'{"constructor":1,"a":'.repeat(10_000)}"x"${'}'.repeat(10_000)}}}`,
				],
			]),
			{ resolve },
		),
	).toThrow(`Invalid value: exceeds the maximum depth of ${MAX_PATH_DEPTH}`);
});

test('parse() rejects intents with names longer than the maximum length', () => {
	const resolve = () => ({ error: {} });
	const submit = (payload: Record<string, unknown>) =>
		parse(
			createFormData([[INTENT, JSON.stringify({ type: 'update', payload })]]),
			{ resolve },
		);
	const key = (length: number) => 'a'.repeat(length);

	// `value.aaa` is as long as the maximum
	expect(() =>
		submit({ name: 'meta', value: { [key(MAX_NAME_LENGTH - 6)]: 'x' } }),
	).not.toThrow();
	expect(() =>
		submit({ name: 'meta', value: { [key(MAX_NAME_LENGTH - 5)]: 'x' } }),
	).toThrow(`Invalid value: exceeds the maximum length of ${MAX_NAME_LENGTH}`);
	expect(() => submit({ name: key(MAX_NAME_LENGTH + 1), value: 'x' })).toThrow(
		`Invalid path: exceeds the maximum length of ${MAX_NAME_LENGTH} characters`,
	);
});

test('parse() rejects an intent with a __proto__ key in its value', () => {
	expect(() =>
		parse(
			createFormData([
				[INTENT, '{"type":"update","payload":{"value":{"__proto__":1}}}'],
			]),
			{ resolve: () => ({ error: {} }) },
		),
	).toThrowError(
		expect.objectContaining({
			name: 'ParseError',
			code: 'INVALID_INTENT',
			message: 'Invalid value: "__proto__" is not a valid key',
		}),
	);
});

test('parse() leaves out anything else in the intent', () => {
	const submission = parse(
		createFormData([
			['title', 'x'],
			[
				INTENT,
				JSON.stringify({
					type: 'validate',
					payload: { name: 'title' },
					other: [[]],
				}),
			],
		]),
		{ resolve: () => ({ error: {} }) },
	);

	expect(submission.reply().intent).toEqual({
		type: 'validate',
		payload: { name: 'title' },
	});
});

test('parse() rejects intents with a name or index of the wrong type', () => {
	const resolve = () => ({ error: {} });
	const submit = (type: string, payload: Record<string, unknown>) =>
		parse(
			createFormData([
				['items', 'a'],
				['items', 'b'],
				[INTENT, JSON.stringify({ type, payload })],
			]),
			{ resolve },
		);

	expect(() =>
		submit('update', { name: 'items', index: 0, value: 'x' }),
	).not.toThrow();
	expect(() =>
		submit('update', { name: ['items', '__proto__', 'polluted'], value: 'x' }),
	).toThrow('Unknown form control intent');
	expect(() =>
		submit('insert', { name: ['items', '__proto__', 'polluted'] }),
	).toThrow('Unknown form control intent');
	expect(() => submit('remove', { name: 'items', index: '0' })).toThrow(
		'Unknown form control intent',
	);
	expect(() => submit('reorder', { name: 'items', from: 0, to: [1] })).toThrow(
		'Unknown form control intent',
	);
	expect(Object.hasOwn(Array.prototype, 'polluted')).toBe(false);
});

test('parse() leaves out a malformed form state', () => {
	const resolve = () => ({ error: {} });
	const submit = (state: FormDataEntryValue) =>
		parse(
			createFormData([
				['email', 'x'],
				[STATE, state],
			]),
			{ resolve },
		);

	expect(submit('{"validated":{"email":true}}').reply().state).toEqual({
		validated: { email: true },
	});

	for (const state of [
		'x',
		'{"validated":[]}',
		'{"validated":null}',
		'[]',
		'null',
		'{"validated":{"email":[]}}',
		'{"validated":{"email":"yes"}}',
		new File(['{}'], 'state.json'),
	]) {
		expect(submit(state).reply().state).toBeUndefined();
	}

	// Anything else in the state is left out
	expect(
		submit('{"validated":{"email":true},"other":[[]]}').reply().state,
	).toEqual({ validated: { email: true } });
});

test('parse() throws a ParseError for a malformed intent', () => {
	const resolve = () => ({ error: {} });
	const submit = (intent: FormDataEntryValue) => () =>
		parse(
			createFormData([
				['email', 'a@example.com'],
				['tasks[0]', 'a'],
				[INTENT, intent],
			]),
			{ resolve },
		);

	for (const intent of [
		'x',
		'{"type":1,"payload":{}}',
		// These fail while the intent is applied
		'{"type":"reset","payload":{"name":"a["}}',
		'{"type":"insert","payload":{"name":"email"}}',
		// A key on a list, as it would hide the list's methods
		'{"type":"update","payload":{"name":"tasks.map","value":"x"}}',
		'{"type":"insert","payload":{"name":"tasks.0"}}',
		new File(['{}'], 'intent.json'),
	]) {
		expect(submit(intent)).toThrowError(ParseError);
		expect(submit(intent)).toThrowError(
			expect.objectContaining({ code: 'INVALID_INTENT' }),
		);
	}

	try {
		submit('x')();
		expect.unreachable();
	} catch (error) {
		expect(isParseError(error)).toBe(true);
	}
});
