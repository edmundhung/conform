import { describe, test, expect } from 'vitest';
import {
	type FieldMetadata,
	getInputProps,
	getTextareaProps,
	getSelectProps,
	getFieldsetProps,
} from '@conform-to/react';

function createFieldMetadata(): FieldMetadata<string> {
	return {
		key: undefined,
		id: 'test',
		name: 'message',
		formId: 'example',
		errorId: 'test-error',
		descriptionId: 'test-description',
		initialValue: undefined,
		defaultValue: undefined,
		defaultOptions: undefined,
		defaultChecked: undefined,
		value: undefined,
		errors: undefined,
		allErrors: {},
		valid: true,
		dirty: false,
	};
}

function getProps(metadata: FieldMetadata<any>) {
	return {
		id: metadata.id,
		name: metadata.name,
		form: metadata.formId,
	};
}

describe('conform-react', () => {
	test('getInputProps compares serialized checkbox and radio values', () => {
		const metadata = createFieldMetadata();
		const props = getProps(metadata);
		const list: FieldMetadata<string[]> = {
			...metadata,
			name: 'message',
			initialValue: ['2', 'on'],
			value: undefined,
			getFieldList: () => [],
		};
		expect(
			getInputProps(
				{ ...metadata, initialValue: '0' },
				{ type: 'radio', value: 0 },
			),
		).toEqual({ ...props, type: 'radio', value: '0', defaultChecked: true });
		expect(getInputProps(list, { type: 'checkbox', value: 2 })).toEqual({
			...props,
			type: 'checkbox',
			value: '2',
			defaultChecked: true,
		});
		expect(getInputProps(list, { type: 'checkbox' })).toEqual({
			...props,
			type: 'checkbox',
			value: 'on',
			defaultChecked: true,
		});
		expect(getInputProps(metadata, { type: 'checkbox', value: false })).toEqual(
			{
				...props,
				type: 'checkbox',
			},
		);
	});

	test('getInputProps', () => {
		const metadata = createFieldMetadata();
		const props = getProps(metadata);

		expect(
			getInputProps(
				{
					...metadata,
					initialValue: 'string',
					required: true,
					min: 1,
					max: 10,
					step: 1,
					minLength: 1,
					maxLength: 2,
					pattern: '[0-9]+',
					multiple: true,
				},
				{ type: 'text' },
			),
		).toEqual({
			...props,
			type: 'text',
			defaultValue: 'string',
			required: true,
			min: 1,
			max: 10,
			step: 1,
			minLength: 1,
			maxLength: 2,
			pattern: '[0-9]+',
			multiple: true,
		});
		expect(
			getInputProps(metadata, { type: 'text', ariaDescribedBy: 'something' }),
		).toEqual({
			...props,
			type: 'text',
			'aria-describedby': 'something',
		});
		expect(
			getInputProps(
				{
					...metadata,
					errors: ['required'],
				},
				{
					type: 'text',
				},
			),
		).toEqual({
			...props,
			type: 'text',
			'aria-invalid': true,
			'aria-describedby': 'test-error',
		});
		expect(
			getInputProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ type: 'text', ariaDescribedBy: 'something' },
			),
		).toEqual({
			...props,
			type: 'text',
			'aria-invalid': true,
			'aria-describedby': 'test-error something',
		});
		expect(
			getInputProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ type: 'text', ariaAttributes: false },
			),
		).toEqual({
			...props,
			type: 'text',
		});
		expect(getInputProps(metadata, { type: 'checkbox' })).toEqual({
			...props,
			type: 'checkbox',
			value: 'on',
			defaultChecked: false,
		});
		expect(
			getInputProps({ ...metadata, initialValue: 'on' }, { type: 'radio' }),
		).toEqual({
			...props,
			type: 'radio',
			value: 'on',
			defaultChecked: true,
		});
		expect(
			getInputProps(
				{ ...metadata, initialValue: 'something else' },
				{ type: 'checkbox', value: 'something else' },
			),
		).toEqual({
			...props,
			type: 'checkbox',
			value: 'something else',
			defaultChecked: true,
		});
		expect(
			getInputProps(
				{ ...metadata, initialValue: 'something else' },
				{ type: 'checkbox', value: 'something else' },
			),
		).toEqual({
			...props,
			type: 'checkbox',
			value: 'something else',
			defaultChecked: true,
		});
		expect(getInputProps(metadata, { type: 'file' })).toEqual({
			...props,
			type: 'file',
		});
		expect(
			getInputProps(
				{
					...metadata,
					initialValue: 'string',
					required: true,
					min: 1,
					max: 10,
					step: 1,
					minLength: 1,
					maxLength: 2,
					pattern: '[0-9]+',
					multiple: true,
					accept: 'image/*',
				},
				{ type: 'hidden' },
			),
		).toEqual({
			...props,
			type: 'hidden',
			defaultValue: 'string',
		});
		expect(
			getInputProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ type: 'hidden' },
			),
		).toEqual({
			...props,
			type: 'hidden',
			'aria-invalid': true,
			'aria-describedby': 'test-error',
		});
	});

	test('getInputProps preserves the calendar date of a serialized date', () => {
		const metadata = createFieldMetadata();
		const initialValue = '2024-02-29T23:45:00-08:00';
		const field = { ...metadata, initialValue };
		expect(getInputProps(field, { type: 'date' }).defaultValue).toEqual(
			'2024-02-29',
		);
		expect(getInputProps(field, { type: 'text' }).defaultValue).toEqual(
			initialValue,
		);
		expect(getInputProps(field, { type: 'date', value: false })).toEqual({
			...getProps(metadata),
			type: 'date',
		});
	});

	test('getInputProps only strips complete times from date defaults', () => {
		const metadata = createFieldMetadata();
		const date = (initialValue: string) =>
			getInputProps({ ...metadata, initialValue }, { type: 'date' })
				.defaultValue;

		expect(date('2024-02-29T09:05')).toBe('2024-02-29');
		expect(date('2024-02-29T09:05:00.123Z')).toBe('2024-02-29');
		for (const value of [
			'2024-02-29T24:01',
			'2024-02-29T09:60',
			'2024-02-29T09:05:60Z',
			'2024-02-29T09:05+02:60',
			'2024-02-29T09:05:00Zextra',
		]) {
			expect(date(value)).toBe(value);
		}
	});

	test('getTextareaProps', () => {
		const metadata = createFieldMetadata();
		const props = getProps(metadata);

		expect(getTextareaProps(metadata)).toEqual(props);
		expect(
			getTextareaProps({
				...metadata,
				initialValue: 'string',
				required: true,
				min: 1,
				max: 10,
				step: 1,
				minLength: 1,
				maxLength: 2,
				pattern: '[0-9]+',
				multiple: true,
			}),
		).toEqual({
			...props,
			defaultValue: 'string',
			required: true,
			minLength: 1,
			maxLength: 2,
		});
		expect(getTextareaProps({ ...metadata, errors: ['required'] })).toEqual({
			...props,
			'aria-invalid': true,
			'aria-describedby': 'test-error',
		});
		expect(
			getTextareaProps(metadata, { ariaDescribedBy: 'something' }),
		).toEqual({
			...props,
			'aria-describedby': 'something',
		});
		expect(
			getTextareaProps({
				...metadata,
				errors: ['required'],
			}),
		).toEqual({
			...props,
			'aria-invalid': true,
			'aria-describedby': 'test-error',
		});
		expect(
			getTextareaProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ ariaDescribedBy: 'something' },
			),
		).toEqual({
			...props,
			'aria-invalid': true,
			'aria-describedby': 'test-error something',
		});
		expect(
			getTextareaProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ ariaAttributes: false },
			),
		).toEqual(props);
	});

	test('getSelectProps', () => {
		const metadata = createFieldMetadata();
		const props = getProps(metadata);

		expect(getSelectProps(metadata)).toEqual(props);
		expect(
			getSelectProps({
				...metadata,
				initialValue: 'string',
				required: true,
				min: 1,
				max: 10,
				step: 1,
				minLength: 1,
				maxLength: 2,
				pattern: '[0-9]+',
				multiple: true,
			}),
		).toEqual({
			...props,
			defaultValue: 'string',
			required: true,
			multiple: true,
		});
		expect(getSelectProps({ ...metadata, errors: ['required'] })).toEqual({
			...props,
			'aria-invalid': true,
			'aria-describedby': 'test-error',
		});
		expect(getSelectProps(metadata, { ariaDescribedBy: 'something' })).toEqual({
			...props,
			'aria-describedby': 'something',
		});
		expect(
			getSelectProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ ariaDescribedBy: 'something' },
			),
		).toEqual({
			...props,
			'aria-invalid': true,
			'aria-describedby': 'test-error something',
		});
		expect(
			getSelectProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ ariaAttributes: false },
			),
		).toEqual(props);
	});

	test('getFieldsetProps', () => {
		const metadata = createFieldMetadata();
		const props = getProps(metadata);

		expect(getFieldsetProps(metadata)).toEqual(props);
		expect(getFieldsetProps(metadata, { ariaAttributes: true })).toEqual(props);
		expect(
			getFieldsetProps({
				...metadata,
				errors: ['required'],
			}),
		).toEqual({
			...props,
			'aria-describedby': 'test-error',
		});
		expect(
			getFieldsetProps(metadata, { ariaDescribedBy: 'something' }),
		).toEqual({
			...props,
			'aria-describedby': 'something',
		});
		expect(
			getFieldsetProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ ariaDescribedBy: 'something' },
			),
		).toEqual({
			...props,
			'aria-describedby': 'test-error something',
		});
		expect(
			getFieldsetProps(
				{
					...metadata,
					errors: ['required'],
				},
				{ ariaAttributes: false },
			),
		).toEqual(props);
	});
});
