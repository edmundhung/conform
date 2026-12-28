import {
	createControl,
	getFormData,
	preserveInputs,
	subscribeFormData,
	toFormEntries,
} from '@conform-to/dom/future';
import {
	useEffect,
	useRef,
	useSyncExternalStore,
	useCallback,
	useMemo,
	useState,
	useLayoutEffect,
	forwardRef,
} from 'react';
import type {
	Control,
	Selector,
	UseFormDataOptions,
	FormRef,
	BaseControlProps,
	StandardControlOptions,
	DefaultControlValue,
	CheckedControlOptions,
	CustomControlOptions,
	ControlOptions,
} from './types';
import { getFormElement } from './dom';
import { deepEqual } from './util';
import { flushSync } from 'react-dom';

/**
 * Preserves form field values when its contents are unmounted.
 * Useful for multi-step forms and virtualized lists.
 *
 * See https://conform.guide/api/react/future/PreserveBoundary
 */
export function PreserveBoundary(props: {
	/**
	 * A unique name for the boundary within the form. Used to ensure proper
	 * unmount/remount behavior and to isolate preserved inputs between boundaries.
	 */
	name: string;
	/**
	 * The id of the form to associate with. Only needed when the boundary
	 * is rendered outside the form element.
	 */
	form?: string;
	children: React.ReactNode;
}): React.ReactElement {
	// name is used as key so React properly unmounts/remounts when switching
	// between boundaries. Without it, both sides of a ternary share
	// key={undefined} and React reuses the instance (useId and key prop
	// can't help here). This is why name is required.
	return <PreserveBoundaryImpl key={props.name} {...props} />;
}

function PreserveBoundaryImpl(props: {
	name: string;
	form?: string;
	children: React.ReactNode;
}): React.ReactElement {
	const fieldsetRef = useRef<HTMLFieldSetElement>(null);

	// useLayoutEffect to restore values before paint, avoiding flash of default values
	useSafeLayoutEffect(() => {
		const fieldset = fieldsetRef.current;

		if (!fieldset) {
			return;
		}

		return preserveInputs(fieldset, { name: props.name });
	}, [props.name]);

	return (
		<fieldset
			ref={fieldsetRef}
			form={props.form}
			style={{ display: 'contents' }}
		>
			{props.children}
		</fieldset>
	);
}

/**
 * A React hook that lets you sync the state of an input and dispatch native form events from it.
 * This is useful when emulating native input behavior — typically by rendering a hidden base control
 * and syncing it with a custom input.
 *
 * **Example:**
 * ```ts
 * const control = useControl(options);
 * ```
 */
export function useControl<Value, DefaultValue>(
	options: CustomControlOptions<Value, DefaultValue>,
): Control<Value, DefaultValue, Value>;
export function useControl<Value extends DefaultControlValue>(
	options?: StandardControlOptions<Value>,
): Control<Value>;
export function useControl(
	options: CheckedControlOptions,
): Control<boolean, string>;
export function useControl(options: ControlOptions = {}): Control<any> {
	const optionsRef = useRef(options);

	useEffect(() => {
		optionsRef.current = options;
	});

	const [control] = useState(() =>
		createControl(() => optionsRef.current, {
			// Fieldset mode renders hidden inputs from defaultValue. Render them
			// before change() dispatches events, so listeners see the new value.
			flush: flushSync,
		}),
	);
	const getSnapshot = () => control.getSnapshot({ controlOptions: options });
	const snapshot = useSyncExternalStore(
		control.subscribe,
		getSnapshot,
		getSnapshot,
	);
	const formRef = useMemo(
		() => ({
			get current() {
				return control.form;
			},
		}),
		[control],
	);

	return {
		// From this render's options, unless change() set a fieldset's value
		defaultValue: snapshot.draft
			? snapshot.draft.value
			: getDefaultPayload(options),
		get payload() {
			return snapshot.payload;
		},
		get value() {
			return snapshot.value;
		},
		get checked() {
			return snapshot.checked;
		},
		get options() {
			return snapshot.options;
		},
		get files() {
			return snapshot.files;
		},
		formRef,
		register: control.register,
		change: control.change as (value: unknown) => void,
		focus: control.focus,
		blur: control.blur,
	};
}

function getDefaultPayload(options: ControlOptions): unknown {
	if (
		'defaultChecked' in options &&
		typeof options.defaultChecked === 'boolean'
	) {
		return options.defaultChecked ? (options.value ?? 'on') : null;
	}

	if ('defaultValue' in options) {
		return options.defaultValue;
	}
}

/**
 * A React hook that lets you subscribe to the current `FormData` of a form and derive a custom value from it.
 * The selector runs whenever the form's structure or data changes, and the hook re-renders only when the result is deeply different.
 *
 * Returns `undefined` when the form element is not available (e.g., on SSR or initial client render),
 * unless a `fallback` is provided.
 *
 * See https://conform.guide/api/react/future/useFormData
 *
 * **Example:**
 * ```ts
 * const value = useFormData(
 *   formRef,
 *   formData => formData.get('fieldName') ?? '',
 * );
 * ```
 */
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value>,
	options: UseFormDataOptions<Value> & {
		acceptFiles: true;
		fallback: Value;
	},
): Value;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value>,
	options: UseFormDataOptions & {
		acceptFiles: true;
	},
): Value | undefined;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<URLSearchParams, Value>,
	options: UseFormDataOptions<Value> & {
		acceptFiles?: false;
		fallback: Value;
	},
): Value;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<URLSearchParams, Value>,
	options?: UseFormDataOptions & {
		acceptFiles?: false;
	},
): Value | undefined;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value> | Selector<URLSearchParams, Value>,
	options?: UseFormDataOptions & {
		acceptFiles?: boolean;
		fallback?: Value;
	},
): Value | undefined;
export function useFormData<Value>(
	formRef: FormRef,
	select: Selector<FormData, Value> | Selector<URLSearchParams, Value>,
	options?: UseFormDataOptions<Value>,
): Value | undefined {
	const acceptFiles = options?.acceptFiles ?? false;
	const snapshotRef = useRef<FormDataSnapshot<Value> | null>(null);

	const value = useSyncExternalStore(
		useCallback(
			(callback) => {
				// subscribeFormData reports the current data right away. React swaps in
				// this render's getSnapshot only after subscribing, so store that data
				// without asking React to read it with the previous one.
				let subscribing = true;
				const unsubscribe = subscribeFormData(
					() => getFormElement(formRef),
					(data) => {
						const form = getFormElement(formRef);
						const previous = snapshotRef.current;

						snapshotRef.current =
							data && form
								? {
										form,
										acceptFiles,
										data,
										// Keep the previous result only if it was selected from the same form and file mode
										value:
											previous?.form === form &&
											previous.acceptFiles === acceptFiles
												? previous.value
												: undefined,
									}
								: null;

						if (!subscribing) {
							callback();
						}
					},
					{ acceptFiles },
				);

				subscribing = false;

				return unsubscribe;
			},
			[formRef, acceptFiles],
		),
		() => {
			const formElement = getFormElement(formRef);

			// Return fallback if form is not available
			if (!formElement) {
				return options?.fallback;
			}

			// Read the form again if the data came from another form or file mode,
			// e.g. when the form ID changes before the hook subscribes to the new form
			if (
				snapshotRef.current?.form !== formElement ||
				snapshotRef.current.acceptFiles !== acceptFiles
			) {
				snapshotRef.current = readFormDataSnapshot(
					snapshotRef.current,
					formElement,
					acceptFiles,
				);
			}

			const snapshot = snapshotRef.current;
			const result = select(
				snapshot.data as FormData & URLSearchParams,
				snapshot.value,
			);

			if (
				typeof snapshot.value !== 'undefined' &&
				deepEqual(result, snapshot.value)
			) {
				return snapshot.value;
			}

			snapshot.value = result;

			return result;
		},
		() => options?.fallback,
	);

	return value;
}

type FormDataSnapshot<Value> = {
	form: HTMLFormElement;
	acceptFiles: boolean;
	data: FormData | URLSearchParams;
	value: Value | undefined;
};

function readFormDataSnapshot<Value>(
	previous: FormDataSnapshot<Value> | null,
	form: HTMLFormElement,
	acceptFiles: boolean,
	submitter?: HTMLInputElement | HTMLButtonElement | null,
): FormDataSnapshot<Value> {
	const formData = getFormData(form, submitter);

	return {
		form,
		acceptFiles,
		data: acceptFiles
			? formData
			: new URLSearchParams(
					Array.from(formData).map(([key, value]) => [key, value.toString()]),
				),
		// Keep the previous result only if it was selected from the same form and file mode
		value:
			previous?.form === form && previous.acceptFiles === acceptFiles
				? previous.value
				: undefined,
	};
}

/**
 * useLayoutEffect is client-only.
 * This basically makes it a no-op on server
 */
export const useSafeLayoutEffect =
	typeof document === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Keep a mutable ref in sync with the latest value.
 * Useful to avoid stale closures in event handlers or async callbacks.
 */
export function useLatest<Value>(value: Value) {
	const ref = useRef(value);

	useSafeLayoutEffect(() => {
		ref.current = value;
	}, [value]);

	return ref;
}

/**
 * A component that renders hidden base control(s) based on the shape of defaultValue.
 * Used with useControl to sync complex values with form data.
 *
 * **Example:**
 * ```tsx
 * const control = useControl<{ street: string; city: string }>({
 *   defaultValue: { street: '123 Main St', city: 'Anytown' },
 *   parse(payload) {
 * 	   if (
 *       typeof payload === 'object' &&
 *       payload !== null &&
 *       'street' in payload &&
 *       'city' in payload &&
 *       typeof payload.street === 'string' &&
 *       typeof payload.city === 'string'
 *     ) {
 *       return payload;
 *     }
 *
 *     throw new Error('Unexpected payload shape');
 *   },
 * });
 *
 * <BaseControl
 *   type="fieldset"
 *   name="address"
 *   ref={control.register}
 *   defaultValue={control.defaultValue}
 * />
 * ```
 */
export const BaseControl = forwardRef<
	| HTMLInputElement
	| HTMLSelectElement
	| HTMLTextAreaElement
	| HTMLFieldSetElement,
	BaseControlProps
>(function BaseControl(props, ref) {
	// The string an input renders for a value: '' for null, files, lists and objects
	function formatValue(value: unknown): string {
		const [entry, ...rest] = toFormEntries(value);

		// Only a value that isn't a list or object has an entry without a name
		return entry && entry[0] === '' && rest.length === 0 ? entry[1] : '';
	}

	if (props.type === 'fieldset') {
		const { name, form, defaultValue, hidden = true, ...fieldsetProps } = props;

		return (
			<fieldset
				{...fieldsetProps}
				ref={ref as React.ForwardedRef<HTMLFieldSetElement>}
				name={name}
				form={form}
				hidden={hidden}
			>
				{toFormEntries(defaultValue, { name }).map(([inputName, value]) => (
					<input
						key={inputName}
						name={inputName}
						defaultValue={value}
						form={form}
					/>
				))}
			</fieldset>
		);
	}

	if (props.type === 'select') {
		const {
			defaultValue,
			multiple = Array.isArray(defaultValue),
			hidden = true,
			...selectProps
		} = props;

		if (multiple) {
			const defaultOptions = Array.isArray(defaultValue)
				? defaultValue.map(formatValue)
				: [formatValue(defaultValue)];

			return (
				<select
					{...selectProps}
					ref={ref as React.ForwardedRef<HTMLSelectElement>}
					defaultValue={defaultOptions}
					hidden={hidden}
					multiple
				>
					{defaultOptions.map((option, index) => (
						<option key={index} value={option}>
							{option}
						</option>
					))}
				</select>
			);
		}

		const defaultOption = formatValue(defaultValue);

		return (
			<select
				{...selectProps}
				ref={ref as React.ForwardedRef<HTMLSelectElement>}
				defaultValue={defaultOption}
				hidden={hidden}
			>
				{[defaultOption].map((option, index) => (
					<option key={index} value={option}>
						{option}
					</option>
				))}
			</select>
		);
	}

	if (props.type === 'textarea') {
		const { defaultValue, hidden = true, ...textareaProps } = props;

		return (
			<textarea
				{...textareaProps}
				defaultValue={formatValue(defaultValue)}
				ref={ref as React.ForwardedRef<HTMLTextAreaElement>}
				hidden={hidden}
			/>
		);
	}

	if (props.type === 'checkbox' || props.type === 'radio') {
		const {
			defaultValue = 'on',
			value = defaultValue,
			hidden = true,
			...inputProps
		} = props;

		return (
			<input
				{...inputProps}
				ref={ref as React.ForwardedRef<HTMLInputElement>}
				value={value}
				hidden={hidden}
			/>
		);
	}

	const { defaultValue, hidden = true, ...inputProps } = props;

	return (
		<input
			{...inputProps}
			ref={ref as React.ForwardedRef<HTMLInputElement>}
			defaultValue={
				defaultValue !== undefined ? formatValue(defaultValue) : undefined
			}
			hidden={hidden}
		/>
	);
});
