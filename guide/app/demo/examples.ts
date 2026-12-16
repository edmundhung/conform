import type { TicketCopy } from './messages';
import { ticketDefaults, ticketPrice } from './schema';

export const frameworks = {
	'React Router': {
		imports: `import { Form, useActionData } from 'react-router';
import type { action } from './server';`,
		setup: `const lastResult =
  useActionData<typeof action>();`,
		submit: 'method="post"',
		serverImports: '',
		server: `export async function action({ request }: { request: Request }) {
  return checkTickets(await request.formData());
}`,
	},
	'Next.js': {
		imports: `'use client';

import { useActionState } from 'react';
import { reserve } from './server';`,
		setup: `const [lastResult, action] =
  useActionState(reserve, null);`,
		submit: 'action={action}',
		serverImports: "'use server';\n\n",
		server: `export async function reserve(previous: unknown, formData: FormData) {
  return checkTickets(formData);
}`,
	},
	'TanStack Start': {
		imports: `import { useActionState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { reserve } from './server';`,
		setup: `const submit = useServerFn(reserve);
const [lastResult, action] = useActionState(
  (_: unknown, data: FormData) => submit({ data }),
  null,
);`,
		submit: 'action={action}',
		serverImports: "import { createServerFn } from '@tanstack/react-start';\n",
		server: `export const reserve = createServerFn({ method: 'POST' })
  .validator((data: FormData) => data)
  .handler(({ data }) => checkTickets(data));`,
	},
	Astro: {
		imports: `import type { SubmissionResult } from '@conform-to/react';`,
		setup: '',
		submit: 'method="post" action={action}',
		serverImports: "import { defineAction } from 'astro:actions';\n",
		server: `export const server = {
  reserve: defineAction({ accept: 'form', handler: checkTickets }),
};`,
	},
	React: {
		imports: `import { useActionState } from 'react';`,
		setup: `const [lastResult, action] = useActionState(
  (_: unknown, body: FormData) =>
    fetch('/tickets', { method: 'POST', body })
      .then(response => response.json()),
  null,
);`,
		submit: 'action={action}',
		serverImports: '',
		server: `export async function POST(request: Request) {
  return Response.json(await checkTickets(await request.formData()));
}`,
	},
};

export const schemas = {
	Zod: {
		imports: `import { coerceFormValue, getConstraints } from '@conform-to/zod/v4';
import { z } from 'zod';`,
		rules: `const rules = z.object({
  email: z.email(),
  tickets: z.int().min(1).max(5),
});`,
		validate: `const result = schema.safeParse(submission.payload);
  if (!result.success) {
    return report(submission, { error: result.error });
  }
  const { tickets } = result.data;`,
	},
	Valibot: {
		imports: `import { coerceFormValue, getConstraints } from '@conform-to/valibot';
import * as v from 'valibot';`,
		rules: `const rules = v.object({
  email: v.pipe(v.string(), v.email()),
  tickets: v.pipe(v.number(), v.integer(),
    v.minValue(1), v.maxValue(5)),
});`,
		validate: `const result = v.safeParse(schema, submission.payload);
  if (!result.success) {
    return report(submission, { error: { issues: result.issues } });
  }
  const { tickets } = result.output;`,
	},
	'Standard Schema': {
		imports: `import { object, string, number } from 'yup';`,
		rules: `const schema = object({
  email: string().email().required(),
  tickets: number().integer()
    .min(1).max(5).required(),
});`,
		validate: `const result = await schema['~standard'].validate(submission.payload);
  if (result.issues) return report(submission, { error: result });
  const { tickets } = result.value;`,
	},
	Custom: {
		imports: `import type { FormError, FormValue } from '@conform-to/react';`,
		rules: `export type Validator = (
  data: Record<string, FormValue>,
) => { error: FormError | null };

export const schema: Validator = (data) => {
  const fieldErrors: Record<string, string[]> = {};
  if (typeof data.email !== 'string' || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(data.email)) {
    fieldErrors.email = ['Enter a valid email address.'];
  }

  const count = Number(data.tickets);
  if (typeof data.tickets !== 'string' || !Number.isInteger(count) || count < 1 || count > 5) {
    fieldErrors.tickets = ['Enter a whole number from 1 to 5.'];
  }

  return {
    error: Object.keys(fieldErrors).length ? { formErrors: null, fieldErrors } : null,
  };
};`,
		validate: `const { error } = schema(submission.payload);
  if (error) return report(submission, { error });
  const tickets = Number(submission.payload.tickets);`,
	},
};

const customHook = `const { useForm } = configureForms({
  isSchema: (input): input is Validator =>
    typeof input === 'function',
  validateSchema: (validate, data) =>
    validate(data),
});`;

export type Framework = keyof typeof frameworks;
export type Library = keyof typeof schemas;

const astroSetup = `const result =
  Astro.getActionResult(actions.reserve);`;
const astroForm = `<TicketForm client:load
  action={actions.reserve.queryString}
  lastResult={result?.data} />`;
const astroPage = `---
import { actions } from 'astro:actions';
import TicketForm from '../TicketForm';

${astroSetup}
---
${astroForm}`;

function previewSetup(framework: Framework) {
	const { imports, setup } = frameworks[framework];
	switch (framework) {
		case 'React Router':
		case 'Next.js':
			return `${imports}\n\n${setup}`;
		case 'Astro':
			return `${astroSetup}\n${astroForm}`;
		default:
			return setup;
	}
}

export function ticketExample(
	framework: Framework,
	library: Library,
	text: TicketCopy,
) {
	const { imports, setup, submit } = frameworks[framework];
	const { rules, imports: schemaImports } = schemas[library];
	const constraints = library === 'Zod' || library === 'Valibot';
	const custom = library === 'Custom';
	const tag = framework === 'React Router' ? 'Form' : 'form';
	const options = `const { form, fields } = useForm(schema, {
  lastResult,${constraints ? '\n  constraint,' : ''}
  shouldValidate: 'onBlur',
  shouldRevalidate: 'onInput',`;
	const schema = constraints
		? `${rules}
const schema = coerceFormValue(rules);
const constraint = getConstraints(rules);`
		: rules;
	const preview = `${previewSetup(framework)}

${options}
});

<${tag} {...form.props} ${submit}>
  <input name={fields.email.name} type="email" />
  {fields.email.errors}
  <input name={fields.tickets.name} type="number" />
  {fields.tickets.errors}
  <button>${text.reserve}</button>
</${tag}>`;
	const props =
		framework === 'Astro'
			? `{ action, lastResult }: {
  action: string;
  lastResult?: SubmissionResult;
}`
			: '';
	const schemaExports = constraints ? 'schema, constraint' : 'schema';
	const emailAttributes = constraints
		? '\n        required={fields.email.required}'
		: '';
	const ticketAttributes = constraints
		? `
        min={fields.tickets.min}
        max={fields.tickets.max}
        required={fields.tickets.required}`
		: '';
	const form = `${imports}
import { ${custom ? 'configureForms' : 'useForm'}, useFormData } from '@conform-to/react';
import { ${custom ? 'schema, type Validator' : schemaExports} } from './schema';${custom ? `\n\n${customHook}` : ''}

export default function TicketForm(${props}) {
  ${[setup, options].filter(Boolean).join('\n').replaceAll('\n', '\n  ')}
    defaultValue: { email: '${ticketDefaults.email}', tickets: ${ticketDefaults.tickets} },
  });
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
        aria-describedby={fields.email.ariaDescribedBy}${emailAttributes}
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
        aria-describedby={fields.tickets.ariaDescribedBy}${ticketAttributes}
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
}${framework === 'React Router' ? "\n\nexport { action } from './server';" : ''}`;

	return {
		schema: custom
			? customHook
			: constraints
				? schema
				: `${schemaImports}\n${schema}`,
		preview,
		files: {
			form,
			schema: `${schemaImports}\n\n${schema}${custom ? '' : `\n\nexport { ${schemaExports} };`}`,
			server: serverExample(framework, library, text),
			page: framework === 'Astro' ? astroPage : null,
		},
	};
}

function serverExample(
	framework: Framework,
	library: Library,
	text: TicketCopy,
) {
	const { serverImports, server } = frameworks[framework];
	return `${serverImports}import { parseSubmission, report } from '@conform-to/react';
${library === 'Valibot' ? "import * as v from 'valibot';\n" : ''}import { schema } from './schema';

${server}

async function checkTickets(formData: FormData) {
  const submission = parseSubmission(formData);
  ${schemas[library].validate}

  if (tickets > 3) {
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
