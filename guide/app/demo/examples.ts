import type { TicketCopy } from './messages';
import { ticketPrice } from './schema';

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
  shouldRevalidate: 'onInput',${expanded ? "\n  defaultValue: { email: 'hello@example.com', tickets: 2 }," : ''}
});
const { email, tickets } = fields;
const count = useFormData(form.id, (data) => data.get(tickets.name)${expanded ? ', {\n  fallback: tickets.defaultValue,\n}' : ''});
const total = tickets.valid && count ? \`$\${Number(count) * ${ticketPrice}}\` : '—';`;

	if (!expanded) {
		return `${setup}

return (
  <${tag} {...form.props} ${submit}>
    <input type="email" name={email.name} required={email.required} />
    {email.errors}
    <input type="number" name={tickets.name}
      min={tickets.min} max={tickets.max} required={tickets.required} />
    {tickets.errors}
    <output>{total}</output>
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

  return (
    <${tag} {...form.props} ${submit}>
      <label htmlFor={email.id}>${text.email}</label>
      <input
        type="email"
        id={email.id}
        name={email.name}
        defaultValue={email.defaultValue}
        aria-invalid={email.ariaInvalid}
        aria-describedby={email.ariaDescribedBy}
        required={email.required}
      />
      <div id={email.errorId} role="alert">{email.errors}</div>
      <label htmlFor={tickets.id}>${text.tickets}</label>
      <input
        type="number"
        id={tickets.id}
        name={tickets.name}
        defaultValue={tickets.defaultValue}
        aria-invalid={tickets.ariaInvalid}
        aria-describedby={tickets.ariaDescribedBy}
        min={tickets.min}
        max={tickets.max}
        required={tickets.required}
      />
      <div id={tickets.errorId} role="alert">{tickets.errors}</div>
      <output htmlFor={tickets.id}>{total}</output>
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
    const tickets = ['${text.availability}'];
    return report(submission, { error: { fieldErrors: { tickets } } });
  }

  return report(submission, { error: null });
}`;
}
