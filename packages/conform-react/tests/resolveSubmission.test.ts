import { expect, test, vi } from 'vitest';
import type { IntentHandler } from '../future';
import { isParseError, resolveSubmission } from '../future';
import { serializeIntent } from '../future/intent';

test('resolveSubmission', () => {
	const customHandlers = {
		copyField: {
			parse: vi.fn((payload) => payload),
			resolve: vi.fn(({ value, payload }) => ({
				...value,
				confirm: payload,
			})),
		},
	} satisfies Record<string, IntentHandler>;

	expect(
		resolveSubmission({
			intent: null,
			payload: { email: 'test@example.com' },
			fields: ['email'],
		}),
	).toEqual({
		intent: { type: 'submit', payload: undefined },
		targetValue: { email: 'test@example.com' },
	});

	expect(
		resolveSubmission({
			intent: 'reset()',
			payload: { email: 'test@example.com' },
			fields: ['email'],
		}),
	).toEqual({
		intent: { type: 'reset', payload: undefined },
		targetValue: undefined,
	});

	expect(
		resolveSubmission(
			{
				intent: 'copyField("email")',
				payload: { email: 'test@example.com' },
				fields: ['email'],
			},
			{
				handlers: customHandlers,
			},
		),
	).toEqual({
		intent: {
			type: 'copyField',
			payload: 'email',
		},
		targetValue: {
			email: 'test@example.com',
			confirm: 'email',
		},
	});

	expect(
		resolveSubmission(
			{
				intent: 'unknown',
				payload: { email: 'test@example.com' },
				fields: ['email'],
			},
			{
				handlers: customHandlers,
			},
		),
	).toEqual({
		intent: {
			type: 'submit',
			payload: 'unknown',
		},
		targetValue: {
			email: 'test@example.com',
		},
	});

	expect(() =>
		resolveSubmission(
			{
				intent: 'unknown()',
				payload: { email: 'test@example.com' },
				fields: ['email'],
			},
			{
				handlers: customHandlers,
			},
		),
	).toThrowError(expect.objectContaining({ code: 'INVALID_INTENT' }));
});

test('resolveSubmission throws a ParseError for an invalid form intent', () => {
	const resolve = (intent: string) => () =>
		resolveSubmission({
			intent,
			payload: { email: 'test@example.com' },
			fields: ['email'],
		});

	for (const intent of [
		// The type isn't registered
		'unknown()',
		// The arguments are malformed
		'update({)',
		// The handler rejects the arguments
		'update({"name":"email"})',
		// The intent fails while it is applied
		'update({"name":"a[","value":"x"})',
		'insert({"name":"email"})',
		'remove({"name":"email","index":0})',
	]) {
		expect(resolve(intent)).toThrowError(
			expect.objectContaining({ name: 'ParseError', code: 'INVALID_INTENT' }),
		);
	}

	// The destination is a key on a list, which can't be set, so the intent fails
	// instead of only clearing the source
	for (const name of ['items.tags', 'items[4294967295]']) {
		expect(() =>
			resolveSubmission({
				intent: `insert(${JSON.stringify({ name, from: 'email' })})`,
				payload: { email: 'test@example.com', items: ['a'] },
				fields: ['email', 'items[0]'],
			}),
		).toThrowError(
			expect.objectContaining({ name: 'ParseError', code: 'INVALID_INTENT' }),
		);
	}

	// A `__proto__` key in the value can't be a field name, so it fails like one
	expect(() =>
		resolveSubmission({
			intent: 'update({"name":"meta","value":{"__proto__":{"x":"y"}}})',
			payload: { email: 'test@example.com' },
			fields: ['email'],
		}),
	).toThrowError(
		expect.objectContaining({
			name: 'ParseError',
			code: 'INVALID_NAME',
			message: 'Invalid field name "meta.__proto__"',
		}),
	);

	try {
		resolve('unknown()')();
		expect.unreachable();
	} catch (error) {
		expect(isParseError(error)).toBe(true);
	}
});

test('resolveSubmission keeps errors from custom intent handlers', () => {
	const appError = new Error('Something went wrong');

	try {
		resolveSubmission(
			{
				intent: 'fail()',
				payload: { email: 'test@example.com' },
				fields: ['email'],
			},
			{
				handlers: {
					fail: {
						parse: () => undefined,
						resolve() {
							throw appError;
						},
					},
				},
			},
		);
		expect.unreachable();
	} catch (error) {
		expect(error).toBe(appError);
	}
});

test('resolveSubmission rejects intents that make a list skip indexes', () => {
	const submission = (intent: string | null, items: string[] = ['a']) => ({
		intent,
		payload: { items },
		fields: ['items[0]'],
	});
	const sparse: string[] = [];

	sparse[0] = 'a';
	sparse[2] = 'c';

	expect(
		resolveSubmission(
			submission('update({"name":"items","index":1,"value":"b"})'),
		).targetValue,
	).toEqual({ items: ['a', 'b'] });
	expect(() =>
		resolveSubmission(
			submission('update({"name":"items","index":2,"value":"c"})'),
		),
	).toThrowError('"items[1]" is missing');
	expect(() =>
		resolveSubmission(
			submission('update({"name":"items","index":100000000,"value":"x"})'),
		),
	).toThrowError('"items[1]" is missing');
	expect(() =>
		resolveSubmission(
			submission('insert({"name":"list[100000000]","from":"items[0]"})'),
		),
	).toThrowError('"list[0]" is missing');

	// `from` can't create a list by pointing past the end of one
	expect(
		resolveSubmission(
			submission('insert({"name":"items","from":"items[100000000]"})'),
		).targetValue,
	).toEqual({ items: ['a', undefined] });
	expect(
		resolveSubmission(
			submission('insert({"name":"rows[0].x","from":"rows[1000000000]"})'),
		).targetValue,
	).toEqual({ items: ['a'], rows: [{ x: [undefined] }] });
	// The source field is still cleared when it has a value
	expect(
		resolveSubmission({
			intent: 'insert({"name":"tags","from":"newTag"})',
			payload: { tags: ['a'], newTag: 'b' },
			fields: ['tags[0]', 'newTag'],
		}).targetValue,
	).toEqual({ tags: ['a', 'b'], newTag: '' });

	// Allowed lists can skip indexes, up to their limit
	expect(
		resolveSubmission(
			submission('update({"name":"items","index":2,"value":"c"})'),
			{ allowMissingItems: { items: 3 } },
		).targetValue?.items,
	).toHaveLength(3);
	expect(() =>
		resolveSubmission(
			submission('update({"name":"items","index":100000000,"value":"x"})'),
			{ allowMissingItems: { items: 3 } },
		),
	).toThrowError('"items" has 100000001 items');
	// `undefined` items in an intent's value are kept, not turned into gaps
	expect(
		resolveSubmission(
			submission(
				serializeIntent({
					type: 'update',
					args: [{ name: 'items', value: [undefined, 'b'] }],
				}),
			),
		).targetValue,
	).toEqual({ items: [undefined, 'b'] });
	// Without an intent, nothing is copied, so the form data isn't checked again
	expect(resolveSubmission(submission(null, sparse)).targetValue).toEqual({
		items: sparse,
	});
});
