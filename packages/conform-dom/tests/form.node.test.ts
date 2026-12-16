import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFormContext } from '../form';
import { INTENT, parse } from '../submission';
import { MAX_PATH_DEPTH } from '../formdata';

describe('createFormContext', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	function setupFormData(value: string) {
		class TestElement {}

		const form = {
			elements: [] as unknown[],
			isConnected: true,
		};
		const input = Object.assign(new TestElement(), {
			tagName: 'INPUT',
			type: 'text',
			name: 'name',
			form,
			focus: vi.fn(),
		});

		form.elements = [input];

		vi.stubGlobal('Element', TestElement);
		vi.stubGlobal(
			'FormData',
			class {
				get(name: string) {
					if (name === '__intent__' || name === '__state__') {
						return null;
					}

					return name === 'name' ? value : null;
				}

				entries() {
					return [['name', value]][Symbol.iterator]();
				}
			},
		);
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => form,
			},
		});

		return { input };
	}

	it('keeps errors of validated fields and their children', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		const context = createFormContext({
			formId: 'test-form',
			lastResult: {
				intent: { type: 'validate', payload: { name: 'items' } },
				error: {
					items: ['items error'],
					'items[0]': ['item error'],
					item: ['other error'],
				},
				fields: ['items', 'items[1]', 'item'],
			},
		});
		const state = context.getState();

		expect(state.error).toEqual({
			items: ['items error'],
			'items[0]': ['item error'],
		});
		expect(state.valid['']).toBe(false);
		expect(state.valid.items).toBe(false);
		expect(state.valid['items[0]']).toBe(false);
		expect(state.valid['items[1]']).toBe(true);
		expect(state.valid.item).toBe(true);
	});

	it('marks the parents of every error as invalid in any order', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		// Deeper than any field name, so its parents stop short of the form
		const deepName = `a.b${'.c'.repeat(MAX_PATH_DEPTH)}`;

		for (const names of [
			[deepName, 'a.b'],
			['a.b', deepName],
		]) {
			const context = createFormContext({
				formId: 'test-form',
				lastResult: {
					error: Object.fromEntries(names.map((name) => [name, ['Invalid']])),
					fields: ['a.b'],
				},
			});

			expect(context.getState().valid.a).toBe(false);
		}
	});

	it('moves the validated state of list items by their index', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		const context = createFormContext({
			formId: 'test-form',
			lastResult: {
				intent: { type: 'insert', payload: { name: 'items', index: 1 } },
				state: {
					validated: {
						'items[0]': true,
						'items[1].name': true,
						// Large enough to time out if the whole list is built
						'items[100000000]': true,
					},
				},
				fields: [],
			},
		});

		expect(context.getState().validated).toEqual({
			items: true,
			'items[0]': true,
			'items[2].name': true,
			'items[100000001]': true,
		});
	});

	it('throws if an intent would make a list skip items', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		// The list is an empty object when parsed, so the result leaves it out
		const lastResult = parse(
			new URLSearchParams([
				['items.x', ''],
				[
					INTENT,
					JSON.stringify({
						type: 'reset',
						payload: { name: 'items', index: 100000000 },
					}),
				],
			]),
			{ resolve: (payload) => ({ value: payload }) },
		).reply();

		expect(() =>
			createFormContext({ formId: 'test-form', lastResult }),
		).toThrow('List items can\'t be skipped, but "items[0]" is missing.');
		expect(() =>
			createFormContext({
				formId: 'test-form',
				lastResult: {
					initialValue: { items: ['a'] },
					intent: {
						type: 'update',
						payload: { name: 'items', index: 2, value: 'c' },
					},
				},
			}),
		).toThrow('List items can\'t be skipped, but "items[1]" is missing.');
		expect(
			createFormContext({
				formId: 'test-form',
				lastResult: {
					initialValue: { items: ['a'] },
					intent: {
						type: 'update',
						payload: { name: 'items', index: 1, value: 'b' },
					},
				},
			}).getState().initialValue.items,
		).toEqual(['a', 'b']);
	});

	it('re-applies an intent to a list the default value does not have', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		const lastResult = parse(
			new URLSearchParams([
				['phones[0]', '111'],
				['phones[1]', '222'],
				[
					INTENT,
					JSON.stringify({
						type: 'update',
						payload: { name: 'phones[1]', value: '333' },
					}),
				],
			]),
			{ resolve: (payload) => ({ value: payload }) },
		).reply();
		const context = createFormContext<Record<string, unknown>, unknown>({
			formId: 'test-form',
		});

		context.onUpdate({ lastResult });

		expect(context.getState().value.phones).toEqual(['111', '333']);
	});

	it('handles an error with a very deeply nested name quickly', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		// Long enough to time out if every parent of the name is visited
		const deepName = `meta${'.a'.repeat(100_000)}`;
		const context = createFormContext({
			formId: 'test-form',
			lastResult: {
				intent: { type: 'validate', payload: { name: 'meta' } },
				error: {
					'meta.title': ['Invalid'],
					[deepName]: ['Invalid'],
				},
				fields: ['meta', 'meta.title', deepName],
			},
		});
		const state = context.getState();

		expect(state.error['meta.title']).toEqual(['Invalid']);
		expect(state.valid['meta.title']).toBe(false);
		expect(state.valid.meta).toBe(false);
	});

	it('does not change the validated state of the last result', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		const validated = { email: true };
		const context = createFormContext({
			formId: 'test-form',
			lastResult: {
				state: { validated },
				fields: ['email', 'password'],
			},
		});

		expect(context.getState().validated).toEqual({
			email: true,
			password: true,
		});
		expect(validated).toEqual({ email: true });
	});

	it('keeps last submission errors when initialValue is omitted', () => {
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => null,
			},
		});

		const context = createFormContext({
			formId: 'test-form',
			lastResult: null,
		});

		context.onUpdate({
			lastResult: {
				status: 'error',
				error: {
					name: ['some error message'],
				},
				fields: ['name'],
			},
		});

		expect(context.getState().submissionStatus).toBe('error');
		expect(context.getState().error.name).toEqual(['some error message']);
	});

	it('keeps current values when lastResult omits initialValue', () => {
		const { input } = setupFormData('typed value');

		const context = createFormContext({
			formId: 'test-form',
			defaultValue: {
				name: 'initial value',
			},
			lastResult: null,
		});

		context.onInput({
			target: input,
			defaultPrevented: false,
		} as unknown as Event);

		expect(context.getState().initialValue.name).toBe('initial value');
		expect(context.getState().value.name).toBe('typed value');

		context.onUpdate({
			lastResult: {
				status: 'error',
				error: {
					name: ['some error message'],
				},
				fields: ['name'],
			},
		});

		expect(context.getState().submissionStatus).toBe('error');
		expect(context.getState().value.name).toBe('typed value');
		expect(context.getState().error.name).toEqual(['some error message']);
	});

	it('resets current values when lastResult initialValue is null', () => {
		const { input } = setupFormData('typed value');

		const context = createFormContext({
			formId: 'test-form',
			defaultValue: {
				name: 'initial value',
			},
			lastResult: null,
		});

		context.onInput({
			target: input,
			defaultPrevented: false,
		} as unknown as Event);

		expect(context.getState().value.name).toBe('typed value');

		context.onUpdate({
			lastResult: {
				status: 'error',
				initialValue: null,
				error: {
					name: ['some error message'],
				},
				fields: ['name'],
			},
		});

		expect(context.getState().submissionStatus).toBeUndefined();
		expect(context.getState().value.name).toBe('initial value');
		expect(context.getState().error.name).toBeUndefined();
	});

	it('keeps intent results when React resets the form after a form action', () => {
		let entries: Array<[string, string]> = [];
		const form = {
			elements: [] as unknown[],
			isConnected: true,
			enctype: '',
			getAttribute(name: string) {
				if (name === 'id') {
					return 'test-form';
				}

				if (name === 'action') {
					// React renders a function action as a javascript: URL and
					// resets the form once the action completes.
					return "javascript:throw new Error('React form unexpectedly submitted.')";
				}

				return null;
			},
		};

		vi.stubGlobal(
			'FormData',
			class {
				get(name: string) {
					return entries.find(([key]) => key === name)?.[1] ?? null;
				}

				getAll(name: string) {
					return entries
						.filter(([key]) => key === name)
						.map(([, value]) => value);
				}

				append(name: string, value: string) {
					entries.push([name, value]);
				}

				entries() {
					return entries[Symbol.iterator]();
				}
			},
		);
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => form,
			},
		});

		const context = createFormContext({
			formId: 'test-form',
			defaultValue: {
				id: '1234',
				items: [
					{ id: '111', name: 'ONE' },
					{ id: '222', name: 'TWO' },
					{ id: '333', name: 'THREE' },
					{ id: '444', name: 'FOUR' },
				],
			},
			lastResult: null,
		});

		function submitIntent(intent: unknown, itemNames: string[]) {
			const value = JSON.stringify(intent);
			entries = [
				['id', '1234'],
				...itemNames.map(
					(name, index) => [`items[${index}].name`, name] as [string, string],
				),
				['__intent__', value],
			];

			context.submit({
				target: form,
				submitter: {
					type: 'submit',
					name: '__intent__',
					value,
					getAttribute: () => null,
				},
			} as unknown as SubmitEvent);

			// React resets the form before the action result is reported.
			context.onReset({
				type: 'reset',
				target: form,
				defaultPrevented: false,
			} as unknown as Event);
		}

		submitIntent({ type: 'insert', payload: { name: 'items' } }, [
			'ONE',
			'TWO',
			'THREE',
			'FOUR',
		]);
		context.onUpdate({
			lastResult: {
				intent: { type: 'insert', payload: { name: 'items' } },
				initialValue: {
					id: '1234',
					items: [
						{ name: 'ONE' },
						{ name: 'TWO' },
						{ name: 'THREE' },
						{ name: 'FOUR' },
						null,
					],
				},
				fields: ['id', 'items[0].name'],
			} as any,
		});

		expect(context.getState().initialValue.items).toHaveLength(5);

		submitIntent({ type: 'remove', payload: { name: 'items', index: 0 } }, [
			'ONE',
			'TWO',
			'THREE',
			'FOUR',
			'',
		]);
		context.onUpdate({
			lastResult: {
				intent: { type: 'remove', payload: { name: 'items', index: 0 } },
				initialValue: {
					id: '1234',
					items: [{ name: 'TWO' }, { name: 'THREE' }, { name: 'FOUR' }, null],
				},
				fields: ['id', 'items[0].name'],
			} as any,
		});

		// The inserted item is kept and only the first item is removed.
		expect(context.getState().initialValue.items).toHaveLength(4);
		expect(context.getState().value.items).toEqual([
			{ name: 'TWO' },
			{ name: 'THREE' },
			{ name: 'FOUR' },
			undefined,
		]);

		// A reset that is not from a form action still resets the form.
		context.onReset({
			type: 'reset',
			target: form,
			defaultPrevented: false,
		} as unknown as Event);

		expect(context.getState().initialValue.items).toEqual([
			{ id: '111', name: 'ONE' },
			{ id: '222', name: 'TWO' },
			{ id: '333', name: 'THREE' },
			{ id: '444', name: 'FOUR' },
		]);
	});

	it('only suppresses the automatic reset after an intent form action', () => {
		let entries: Array<[string, string]> = [];
		const form = {
			elements: [] as unknown[],
			isConnected: true,
			enctype: '',
			getAttribute(name: string) {
				if (name === 'id') {
					return 'test-form';
				}

				if (name === 'action') {
					return "javascript:throw new Error('React form unexpectedly submitted.')";
				}

				return null;
			},
		};

		vi.stubGlobal(
			'FormData',
			class {
				get(name: string) {
					return entries.find(([key]) => key === name)?.[1] ?? null;
				}

				getAll(name: string) {
					return entries
						.filter(([key]) => key === name)
						.map(([, value]) => value);
				}

				append(name: string, value: string) {
					entries.push([name, value]);
				}

				entries() {
					return entries[Symbol.iterator]();
				}
			},
		);
		vi.stubGlobal('document', {
			forms: {
				namedItem: () => form,
			},
		});

		const context = createFormContext({
			formId: 'test-form',
			defaultValue: {
				items: [{ name: 'ONE' }],
			},
			lastResult: null,
		});
		const intent = { type: 'insert', payload: { name: 'items' } };

		function submit(options: { intent?: boolean; formaction?: string } = {}) {
			const value = JSON.stringify(intent);
			entries = [
				['items[0].name', 'ONE'],
				...(options.intent ? [['__intent__', value] as [string, string]] : []),
			];

			context.submit({
				target: form,
				submitter: {
					type: 'submit',
					name: options.intent ? '__intent__' : '',
					value: options.intent ? value : '',
					getAttribute: (name: string) =>
						name === 'formaction' ? (options.formaction ?? null) : null,
				},
			} as unknown as SubmitEvent);
		}

		function reset() {
			// React calls form.reset() after a form action, and the browser
			// fires that reset event as trusted, like an ordinary reset.
			context.onReset({
				type: 'reset',
				target: form,
				defaultPrevented: false,
				isTrusted: true,
			} as unknown as Event);
		}

		function reportInsert() {
			context.onUpdate({
				lastResult: {
					intent,
					initialValue: {
						items: [{ name: 'ONE' }, null],
					},
					fields: ['items[0].name'],
				} as any,
			});
		}

		// Grow the list so a reset back to the default value is visible.
		submit({ intent: true });
		reset();
		reportInsert();
		expect(context.getState().initialValue.items).toHaveLength(2);

		// A submitter formaction URL means no automatic reset follows, so
		// the next reset is an ordinary reset.
		submit({ intent: true, formaction: 'https://example.com/submit' });
		reset();
		expect(context.getState().initialValue.items).toHaveLength(1);

		submit({ intent: true });
		reset();
		reportInsert();
		expect(context.getState().initialValue.items).toHaveLength(2);

		// A non-intent submission does not arm the guard, so its automatic
		// reset still resets the form metadata.
		submit();
		reset();
		expect(context.getState().initialValue.items).toHaveLength(1);

		submit({ intent: true });
		reset();
		reportInsert();
		expect(context.getState().initialValue.items).toHaveLength(2);

		// Once the result is reported, an ordinary reset resets the form.
		reset();
		expect(context.getState().initialValue.items).toHaveLength(1);
	});
});
