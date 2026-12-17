import { configureForms } from '@conform-to/react/future';

export const { useForm } = configureForms({
	shouldValidate: 'onInput',
	extendFieldMetadata: (field) => ({
		get pickerProps() {
			return {
				name: field.name,
				defaultSeats: field.defaultOptions,
				error: field.errors?.[0],
			};
		},
	}),
});
