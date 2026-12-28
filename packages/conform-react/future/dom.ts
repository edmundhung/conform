import type { FormRef } from './types';

export function getFormElement(
	formRef: FormRef | undefined,
): HTMLFormElement | null {
	if (typeof formRef === 'undefined') {
		return null;
	}

	if (typeof formRef !== 'string') {
		const element = formRef.current;

		if (!element) {
			return null;
		}

		return element instanceof HTMLFormElement ? element : element.form;
	}

	return document.forms.namedItem(formRef);
}

export function getSubmitEvent(
	event: React.FormEvent<HTMLFormElement>,
): SubmitEvent {
	if (event.type !== 'submit') {
		throw new Error('The event is not a submit event');
	}

	return event.nativeEvent as SubmitEvent;
}
