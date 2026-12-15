import type { TicketCopy } from './messages';
import { ticketDefaults, ticketPrice } from './schema';

export const frameworks = ['React Router', 'Next.js'] as const;
export const libraries = ['Zod', 'Valibot'] as const;

export type Framework = (typeof frameworks)[number];
export type Library = (typeof libraries)[number];

export function formExample(
	framework: Framework,
	text: TicketCopy,
	expanded: boolean,
) {
	const next = framework === 'Next.js';
	const tag = next ? 'form' : 'Form';
	const submit = next ? 'action={action}' : 'method="post"';
	const result = next
		? 'const [lastResult, action] = useActionState(reserve, null);'
		: 'const lastResult = useActionData<typeof action>();';
	const setup = `${result}
const { form, fields } = useForm(schema, {
  lastResult,
  constraint,
  shouldValidate: 'onBlur',
  shouldRevalidate: 'onInput',
  defaultValue: { email: '${ticketDefaults.email}', tickets: ${ticketDefaults.tickets} },
});`;

	if (!expanded) {
		return `${setup}

return (
  <${tag} {...form.props} ${submit}>
    <input type="email" name={fields.email.name}
      defaultValue={fields.email.defaultValue} />
    {fields.email.errors}

    <input type="number" name={fields.tickets.name}
      defaultValue={fields.tickets.defaultValue}
      min={fields.tickets.min}
      max={fields.tickets.max} />
    {fields.tickets.errors}

    <button>${text.reserve}</button>
  </${tag}>
);`;
	}

	const imports = next
		? `'use client';

import { useActionState } from 'react';
import { reserve } from './server';`
		: `import { Form, useActionData } from 'react-router';
import type { action } from './server';`;

	return `${imports}
import { useForm, useFormData } from '@conform-to/react';
import { schema, constraint } from './schema';

export default function TicketForm() {
  ${setup.replaceAll('\n', '\n  ')}
  const count = useFormData(
    form.id,
    (data) => data.get(fields.tickets.name),
    { fallback: fields.tickets.defaultValue },
  );

  return (
    <${tag} {...form.props} ${submit}>
      <label htmlFor={fields.email.id}>${text.email}</label>
      <input
        type="email"
        id={fields.email.id}
        name={fields.email.name}
        defaultValue={fields.email.defaultValue}
        aria-invalid={fields.email.ariaInvalid}
        aria-describedby={fields.email.ariaDescribedBy}
        required={fields.email.required}
      />
      <div id={fields.email.errorId} role="alert">
        {fields.email.errors}
      </div>

      <label htmlFor={fields.tickets.id}>${text.tickets}</label>
      <input
        type="number"
        id={fields.tickets.id}
        name={fields.tickets.name}
        defaultValue={fields.tickets.defaultValue}
        aria-invalid={fields.tickets.ariaInvalid}
        aria-describedby={fields.tickets.ariaDescribedBy}
        min={fields.tickets.min}
        max={fields.tickets.max}
        required={fields.tickets.required}
      />
      <div id={fields.tickets.errorId} role="alert">
        {fields.tickets.errors}
      </div>

      <output htmlFor={fields.tickets.id}>
        {fields.tickets.valid && count
          ? \`$\${Number(count) * ${ticketPrice}}\`
          : '—'}
      </output>
      <button>${text.reserve}</button>
      <div role="status">
        {lastResult?.error === null && '${text.success}'}
      </div>
    </${tag}>
  );
}${next ? '' : "\n\nexport { action } from './server';"}`;
}

export const schemas = {
	Zod: `import { coerceFormValue, getConstraints } from '@conform-to/zod/v4';
import { z } from 'zod';

const ticketSchema = z.object({
  email: z.email(),
  tickets: z.int().min(1).max(5),
});

export const constraint = getConstraints(ticketSchema);
export const schema = coerceFormValue(ticketSchema);`,
	Valibot: `import { coerceFormValue, getConstraints } from '@conform-to/valibot';
import * as v from 'valibot';

const ticketSchema = v.object({
  email: v.pipe(v.string(), v.email()),
  tickets: v.pipe(
    v.number(),
    v.integer(),
    v.minValue(1),
    v.maxValue(5),
  ),
});

export const constraint = getConstraints(ticketSchema);
export const schema = coerceFormValue(ticketSchema);`,
};

export function serverExample(
	framework: Framework,
	library: Library,
	text: TicketCopy,
) {
	const next = framework === 'Next.js';
	const valibot = library === 'Valibot';
	const action = next
		? 'export async function reserve(previous: unknown, formData: FormData) {'
		: `export async function action({ request }: { request: Request }) {
  const formData = await request.formData();`;
	const validate = valibot
		? `const result = v.safeParse(schema, submission.payload);

  if (!result.success) {
    return report(submission, { error: { issues: result.issues } });
  }`
		: `const result = schema.safeParse(submission.payload);

  if (!result.success) {
    return report(submission, { error: result.error });
  }`;

	return `${next ? "'use server';\n\n" : ''}import { parseSubmission, report } from '@conform-to/react';
${valibot ? "import * as v from 'valibot';\n" : ''}import { schema } from './schema';

${action}
  const submission = parseSubmission(formData);
  ${validate}

  if (result.${valibot ? 'output' : 'data'}.tickets > 3) {
    return report(submission, {
      error: {
        fieldErrors: {
          tickets: ['${text.availability}'],
        },
      },
    });
  }

  return report(submission, { error: null });
}`;
}
