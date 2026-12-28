// PROTOTYPE: the server-safe rule for the framework-free core (future/core.ts)
import { it, expect } from 'vitest';
import { parseSubmission, report } from '@conform-to/dom/future';
import { createForm } from '../future/core';

it('creates a form, initializes state, handles a result and reads fields without a DOM', () => {
	expect(typeof document).toBe('undefined');

	const form = createForm<string[]>('signup', {
		defaultValue: { email: '' },
		lastResult: report(parseSubmission(new URLSearchParams('email=a')), {
			error: { fieldErrors: { email: ['Taken'] } },
		}),
	});
	const state = form.initializeState();
	const fields = form.getFieldset<{ email: string }>(state);

	expect(fields.email.id).toContain('signup');
	expect(fields.email.errors).toEqual(['Taken']);

	const action = form.handleResult(
		report(parseSubmission(new URLSearchParams('email=b')), {
			error: { fieldErrors: { email: ['Invalid'] } },
		}),
	);

	expect(action).toBeDefined();

	const next = form.updateState(state, action!);

	expect(form.getField(next, { name: 'email' }).errors).toEqual(['Invalid']);
});
