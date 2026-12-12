import { useState } from 'react';
import { Link } from 'react-router';
import type { Route } from './+types/_index';
import { CopyButton, Fence, useRootLoaderData } from '~/components';
import computer from '~/computer.svg';

export const headers: Route.HeadersFunction = () => ({
	'Cache-Control': 'public, max-age=60',
	'Cloudflare-CDN-Cache-Control': 'max-age=3600',
});

export const meta: Route.MetaFunction = ({ matches }) => {
	const japanese = matches[0].loaderData?.language.code === 'ja';
	return [
		{
			title: japanese
				? 'Conform | React のためのフォームバリデーション'
				: 'Conform | React forms, the HTML way',
		},
		{ name: 'description', content: japanese ? copy.ja.intro : copy.en.intro },
	];
};

const copy = {
	en: {
		intro:
			'Conform adds type-safe validation to native HTML forms. Share one schema between your server and React components.',
		start: 'Get started',
		features: [
			[
				'Progressive enhancement',
				'Start with a native HTML form that works without JavaScript. Add client-side validation when you need it.',
			],
			[
				'Type-safe by default',
				'Infer field names and values directly from your schema, from the server to your React components.',
			],
			[
				'Accessible by design',
				'Connect labels, inputs, and error messages with built-in helpers that handle IDs and ARIA attributes.',
			],
		],
		gist: 'Choose your schema.',
		example:
			'Switch between Zod, Valibot, and Yup to see how the validation changes. The form stays the same.',
		tutorial: 'Follow the tutorial',
		schema: 'Schema library',
	},
	ja: {
		intro:
			'Conform は、Web 標準に基づいて HTML フォームを段階的に強化する、React のための型安全なフォームバリデーションライブラリです。',
		start: 'はじめる',
		features: [
			[
				'段階的な機能強化',
				'JavaScript なしでも動作する HTML フォームから始めて、必要に応じてクライアント側のバリデーションを追加できます。',
			],
			[
				'型安全なフォーム',
				'サーバーから React コンポーネントまで、スキーマからフィールド名と値の型を直接推論します。',
			],
			[
				'アクセシビリティ',
				'組み込みのヘルパーが ID と ARIA 属性を設定し、ラベル、入力欄、エラーメッセージを関連付けます。',
			],
		],
		gist: 'お好みのスキーマで。',
		example:
			'クライアントとサーバーで同じバリデーションルールを使えます。ライブラリを選択すると、Conform での使い方を確認できます。',
		tutorial: 'チュートリアルへ',
		schema: 'スキーマライブラリ',
	},
};

const features = [
	{
		to: '/validation',
		path: 'M9 1h2v1h2v1h2v1h2v1h2v2h-2v1h-2v1h-2v1h-2v1H9v-1H7V9H5V8H3V7H1V5h2V4h2V3h2V2h2zm-8 9V8h2v1h2v1h2v1h2v1h2v-1h2v-1h2V9h2V8h2v2h-2v1h-2v1h-2v1h-2v1H9v-1H7v-1H5v-1H3v-1zm0 4v-2h2v1h2v1h2v1h2v1h2v-1h2v-1h2v-1h2v-1h2v2h-2v1h-2v1h-2v1h-2v1H9v-1H7v-1H5v-1H3v-1z',
	},
	{
		to: '/api/react/useForm',
		path: 'M5 5h2v2H5v2H3v2h2v2h2v2H5v-2H3v-2H1V9h2V7h2zm8 0h2v2h2v2h2v2h-2v2h-2v2h-2v-2h2v-2h2V9h-2V7h-2zM11 3h2v3h-1v3h-1v2h-1v3H9v3H7v-3h1v-3h1V9h1V6h1z',
	},
	{
		to: '/accessibility',
		path: 'M9 1h2v1h1v2h-1v1H9V4H8V2h1zM2 6h3v1h10V6h3v2h-3v1h-3v3h1v2h1v2h1v2h-3v-2h-1v-2H9v2H8v2H5v-2h1v-2h1v-2h1V9H5V8H2z',
	},
];

const schemas = {
	Zod: `import { parseWithZod } from '@conform-to/zod/v4';
import { z } from 'zod';

const schema = z.object({ email: z.email() });`,
	Valibot: `import { parseWithValibot } from '@conform-to/valibot';
import * as v from 'valibot';

const schema = v.object({
  email: v.pipe(v.string(), v.email()),
});`,
	Yup: `import { parseWithYup } from '@conform-to/yup';
import * as yup from 'yup';

const schema = yup.object({
  email: yup.string().email().required(),
});`,
};

function Example() {
	const { language } = useRootLoaderData();
	const text = language.code === 'ja' ? copy.ja : copy.en;
	const [library, setLibrary] = useState<keyof typeof schemas>('Zod');
	const code = `import {
  useForm,
  getFormProps,
  getInputProps,
} from '@conform-to/react';
${schemas[library]}

export default function EmailForm() {
  const [form, { email }] = useForm({
    onValidate({ formData }) {
      return parseWith${library}(formData, { schema });
    },
  });

  return (
    <form method="post" {...getFormProps(form)}>
      <label htmlFor={email.id}>Email</label>
      <input {...getInputProps(email, { type: 'email' })} />
      <div id={email.errorId}>{email.errors}</div>
      <button>Submit</button>
    </form>
  );
}`;

	return (
		<section id="the-gist" className="example ruled">
			<div>
				<h2>{text.gist}</h2>
				<p>{text.example}</p>
				<Link to="/tutorial">
					{text.tutorial} <span aria-hidden>→</span>
				</Link>
			</div>
			<div className="min-w-0">
				<div className="schema-picker" role="group" aria-label={text.schema}>
					{(Object.keys(schemas) as Array<keyof typeof schemas>).map((name) => (
						<button
							key={name}
							type="button"
							aria-pressed={library === name}
							onClick={() => setLibrary(name)}
						>
							{name}
						</button>
					))}
				</div>
				<Fence key={library} language="tsx">
					{code}
				</Fence>
			</div>
		</section>
	);
}

export default function Index() {
	const { language } = useRootLoaderData();
	const japanese = language.code === 'ja';
	const text = japanese ? copy.ja : copy.en;
	const command = 'npm i @conform-to/react';

	return (
		<>
			<section className="hero">
				<div>
					<h1>
						{japanese ? (
							<>
								React フォームを
								<br />
								HTML らしく。
							</>
						) : (
							<>
								React forms,
								<br />
								the HTML way.
							</>
						)}
						<span className="cursor" aria-hidden />
					</h1>
					<p>{text.intro}</p>
					<div className="hero-actions flex flex-wrap items-center gap-4">
						<Link to="/installation" className="get-started">
							{text.start}
							<svg
								viewBox="0 0 20 20"
								width="18"
								height="18"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.8"
								aria-hidden
							>
								<path d="M2 10h15m-6-6 6 6-6 6" />
							</svg>
						</Link>
						<div className="install-command">
							<span aria-hidden>$</span>
							<code>{command}</code>
							<CopyButton text={command} />
						</div>
					</div>
				</div>
				<div className="hero-art">
					<img src={computer} alt="" width="500" height="390" />
				</div>
			</section>
			<section className="features ruled" id={japanese ? '特徴' : 'features'}>
				{features.map(({ to, path }, index) => (
					<div key={to}>
						<svg
							viewBox="0 0 20 20"
							width="36"
							height="36"
							fill="currentColor"
							aria-hidden
						>
							<path d={path} />
						</svg>
						<h2>
							<Link to={to}>{text.features[index][0]}</Link>
						</h2>
						<p>{text.features[index][1]}</p>
					</div>
				))}
			</section>
			<Example />
		</>
	);
}
