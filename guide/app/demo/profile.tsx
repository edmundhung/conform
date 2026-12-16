import { configureForms } from '@conform-to/react/future';
import { useState } from 'react';
import { z } from 'zod';
import { CopyButton } from '~/components';
import { Icon } from '~/icon';
import { Snippet } from './code';

const copy = {
	en: {
		when: 'When to show errors',
		options: {
			onInput: 'As you type',
			onBlur: 'On blur',
			onSubmit: 'On submit',
		},
		try: {
			onInput: 'Type “ab”, then add a third letter.',
			onBlur: 'Type “ab”, then leave the field.',
			onSubmit: 'Type “ab”, then press Check.',
		},
		username: 'Username',
		check: 'Check',
		short: 'Use at least 3 characters.',
		valid: 'Looks good!',
		connect: 'Use your own TextField',
	},
	ja: {
		when: 'エラーを表示するタイミング',
		options: {
			onInput: '入力時',
			onBlur: 'フォーカス移動時',
			onSubmit: '送信時',
		},
		try: {
			onInput: '「ab」と入力して、もう1文字追加してみましょう。',
			onBlur: '「ab」と入力して、フォーカスを外してみましょう。',
			onSubmit: '「ab」と入力して「確認」を押してみましょう。',
		},
		username: 'ユーザー名',
		check: '確認',
		short: '3文字以上で入力してください。',
		valid: '入力内容は正しいです。',
		connect: '独自の TextField を使う',
	},
};

type Locale = keyof typeof copy;
type Timing = keyof typeof copy.en.options;

function profileSchema(locale: Locale) {
	return z.object({ username: z.string().trim().min(3, copy[locale].short) });
}

const schemas = { en: profileSchema('en'), ja: profileSchema('ja') };

function createProfileForm(shouldValidate: Timing) {
	const { useForm } = configureForms({
		shouldValidate,
		shouldRevalidate: 'onInput',
	});
	return function ProfileForm({ locale }: { locale: Locale }) {
		const text = copy[locale];
		const { form, fields } = useForm(schemas[locale], {
			onSubmit(event) {
				event.preventDefault();
			},
		});

		return (
			<form {...form.props} className="profile-form" method="dialog">
				<label htmlFor={fields.username.id}>{text.username}</label>
				<p id={fields.username.descriptionId}>{text.try[shouldValidate]}</p>
				<input
					id={fields.username.id}
					name={fields.username.name}
					type="text"
					autoComplete="off"
					aria-invalid={fields.username.ariaInvalid}
					aria-describedby={`${fields.username.descriptionId} ${fields.username.errorId}`}
				/>
				<button type="submit" className="get-started">
					{text.check}
				</button>
				<div role="status" id={fields.username.errorId}>
					{fields.username.errors}
					{fields.username.touched && fields.username.valid && (
						<>
							<Icon name="check" /> {text.valid}
						</>
					)}
				</div>
			</form>
		);
	};
}

const forms = {
	onInput: createProfileForm('onInput'),
	onBlur: createProfileForm('onBlur'),
	onSubmit: createProfileForm('onSubmit'),
};

export function ProfileDemo({ locale }: { locale: Locale }) {
	const text = copy[locale];
	const [timing, setTiming] = useState<Timing>('onInput');
	const ProfileForm = forms[timing];
	const defaults = configuration(timing);

	return (
		<div className="customize">
			<div className="code-block">
				<div className="code-bar">
					<div className="source-picker" role="group" aria-label={text.when}>
						{(Object.keys(forms) as Timing[]).map((option) => (
							<button
								type="button"
								key={option}
								aria-pressed={timing === option}
								onClick={() => setTiming(option)}
							>
								{text.options[option]}
							</button>
						))}
					</div>
					<CopyButton key={timing} text={defaults} />
				</div>
				<Snippet highlight={/shouldValidate:/}>{defaults}</Snippet>
			</div>
			<ProfileForm locale={locale} />
			<details>
				<summary className="toggle-code">
					<Icon name="plus" />
					<Icon name="minus" />
					{text.connect}
				</summary>
				<div className="example-files">
					<ExampleFile name="forms.ts" code={withTextField(timing)} />
					<ExampleFile name="profile.tsx" code={profile(text)} />
				</div>
			</details>
		</div>
	);
}

function ExampleFile({ name, code }: { name: string; code: string }) {
	return (
		<div className="code-block">
			<div className="code-bar">
				<code>{name}</code>
				<CopyButton key={code} text={code} />
			</div>
			<Snippet>{code}</Snippet>
		</div>
	);
}

function configuration(timing: Timing, extension = '') {
	return `export const { useForm } = configureForms({
  shouldValidate: '${timing}',
  shouldRevalidate: 'onInput',${extension}
});`;
}

function withTextField(timing: Timing) {
	const extension = `
  extendFieldMetadata: (field) => ({
    get textFieldProps() {
      return {
        name: field.name,
        defaultValue: field.defaultValue,
        error: field.errors?.[0],
      };
    },
  }),`;
	return `import { configureForms } from '@conform-to/react';

${configuration(timing, extension)}`;
}

function profile(text: typeof copy.en) {
	return `import { useForm } from './forms';
import { schema } from './schema';
import { TextField } from './ui';

export function ProfileForm() {
  const { form, fields } = useForm(schema, {});

  return (
    <form method="post" {...form.props}>
      <TextField label="${text.username}"
        {...fields.username.textFieldProps} />
      <button>${text.check}</button>
    </form>
  );
}`;
}
