import { describe, expect, it } from 'vitest';
import { createFormContext } from '../form';

describe('createFormContext', () => {
	it('suppresses the automatic reset after an intent form action', () => {
		const form = document.createElement('form');
		form.id = 'test-form';
		// React renders a function action as a javascript: URL and calls
		// form.reset() once the action completes.
		form.setAttribute(
			'action',
			"javascript:throw new Error('React form unexpectedly submitted.')",
		);

		const input = document.createElement('input');
		input.name = 'items[0].name';
		input.defaultValue = 'ONE';
		input.value = 'ONE';
		form.appendChild(input);

		const intent = { type: 'insert', payload: { name: 'items' } };
		const intentButton = document.createElement('button');
		intentButton.type = 'submit';
		intentButton.name = '__intent__';
		intentButton.value = JSON.stringify(intent);
		form.appendChild(intentButton);

		const submitButton = document.createElement('button');
		submitButton.type = 'submit';
		form.appendChild(submitButton);

		document.body.appendChild(form);

		try {
			const context = createFormContext({
				formId: 'test-form',
				defaultValue: {
					items: [{ name: 'ONE' }],
				},
				lastResult: null,
			});

			form.addEventListener('submit', (event) => {
				event.preventDefault();
				context.submit(event);
			});
			form.addEventListener('reset', context.onReset);

			function submit(submitter: HTMLButtonElement) {
				form.dispatchEvent(
					new SubmitEvent('submit', { submitter, cancelable: true }),
				);
			}

			// The automatic reset after an intent submission must not reset
			// the state to the default value before the result is reported.
			// form.reset() fires a trusted reset event in the browser, just
			// like an ordinary reset.
			submit(intentButton);
			form.reset();
			context.onUpdate({
				lastResult: {
					intent,
					initialValue: {
						items: [{ name: 'ONE' }, null],
					},
					fields: ['items[0].name'],
				} as any,
			});
			expect(context.getState().initialValue.items).toHaveLength(2);

			// A second intent keeps the grown list through the automatic
			// reset, instead of rebuilding it from the default value.
			submit(intentButton);
			form.reset();
			expect(context.getState().initialValue.items).toHaveLength(2);
			context.onUpdate({
				lastResult: {
					intent,
					initialValue: {
						items: [{ name: 'ONE' }, null, null],
					},
					fields: ['items[0].name'],
				} as any,
			});
			expect(context.getState().initialValue.items).toHaveLength(3);

			// A reset after a non-intent submission still resets the form.
			submit(submitButton);
			form.reset();
			expect(context.getState().initialValue.items).toHaveLength(1);
		} finally {
			form.remove();
		}
	});
});
