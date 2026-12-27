# useFormData

> The `useFormData` hook is part of Conform's future export. These APIs are experimental and may change in minor versions. [Learn more](https://github.com/edmundhung/conform/discussions/954)

A React hook that subscribes to live form values and derives state from them. Unlike `useForm`, it updates on every input change (but re-renders only when the result changes). Use it for dirty checking, computed values, or conditional UI.

```ts
import { useFormData } from '@conform-to/react/future';

const result = useFormData(formRef, selector, options);
```

To detect form updates, the hook listens to:

- Form events: `input`, `focusout`, `submit`, and `reset`
- DOM mutations:
  - When inputs are mounted or unmounted
  - When the `name`, `form`, or `data-conform` attributes change

> Manual changes to input values (e.g. `input.value = 'foo'`) are not tracked unless they also trigger an event or update the `data-conform` attribute.

## Parameters

### `formRef: FormRef`

A reference to the form to observe. You can pass either:

- A ref object from `useRef()`, pointing to a form-associated element (e.g. `<form>`, `<input>`, `<button>`, etc.)
- A string ID of a form element

### `selector?: (formData: FormData | URLSearchParams, lastResult?: Result) => Result`

A function that derives a value from the current form data. It receives:

- The current form data, which may be:
  - a `URLSearchParams` object if the `acceptFiles` option is not set or `false`
  - a `FormData` object if `acceptFiles: true`
- The previous result, or `undefined` the first time the selector runs for a subscription

Keep the selector pure: derive a result without modifying either argument or causing side effects. Selectors can share the same `URLSearchParams` or `FormData` for an update. If you need to change the parameters, make a copy first with `new URLSearchParams(formData)` when `acceptFiles` is `false`.

When Conform applies several field values in one update, the selector sees the completed values rather than each intermediate change. Individual fields still fire their own `input` and `change` events.

The hook reads the form when it subscribes and on matching form updates. Passing a different form ID or ref object, or toggling `acceptFiles`, starts a new subscription and clears the previous data and result. Changing only `formRef.current` does not clear them, so the selector can still see the previous form's data until the new form sends an update.

The hook will re-run the selector whenever the form changes, and trigger a re-render only if the returned value is not deeply equal to the previous one.

### `options.acceptFiles?: boolean`

Set to `true` to preserve file inputs and receive a `FormData` object in the selector.
If omitted or `false`, the selector receives a `URLSearchParams` object, where all values are coerced to strings.

### `options.fallback?: Value`

The value to return before the current subscription has read any form data (e.g., during SSR or the initial client render).
If provided, the hook returns `Value` instead of `Value | undefined`.

## Returns

The selector's result. Until the current subscription has read form data, the hook skips the selector and returns `fallback` (or `undefined` if omitted).

## Example

### Derive a single field value

```tsx
const name = useFormData(formRef, (formData) => formData.get('name') ?? '', {
  fallback: '',
});

return <p>Hello, {name || 'guest'}!</p>;
```

### Compute a summary from multiple fields

```tsx
const total = useFormData(formRef, (formData) => {
  const prices = ['itemA', 'itemB', 'itemC'];
  return prices.reduce((sum, name) => {
    const value = parseFloat(formData.get(name));
    return sum + (isNaN(value) ? 0 : value);
  }, 0);
});

return <p>Total: ${total?.toFixed(2) ?? 'n/a'}</p>;
```

### Conditionally show a section based on the form data

```tsx
const isSubscribed = useFormData(
  formRef,
  (formData) => formData.get('subscribe') === 'on',
  { fallback: false },
);

return (
  <>
    <label>
      <input type="checkbox" name="subscribe" />
      Subscribe to newsletter
    </label>

    {isSubscribed && <NewsletterPreferences />}
  </>
);
```

## Tips

### You can use any form-related element as the reference

You don't need to pass a reference to the `<form>` element itself. The hook will resolve the associated form automatically, either by:

- the `form` attribute (e.g. `<button form="my-form">`)
- or by traversing up the DOM to find the closest `<form>` ancestor

For example, here's how you might disable an **Add to Cart** button if the item is already selected in the form:

```tsx
function AddToCartButton({ itemId }: { itemId: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isAdded = useFormData(
    buttonRef,
    (formData) => formData.getAll('items').includes(itemId),
    { fallback: false },
  );

  return (
    <button ref={buttonRef} disabled={isAdded}>
      Add to Cart
    </button>
  );
}
```
