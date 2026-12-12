import { useState } from 'react';
import { Link } from 'react-router';
import type { Route } from './+types/_index';
import { Arrow, CopyButton, Fence, useRootLoaderData } from '~/components';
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
			'Conform brings type-safe validation to native HTML forms. Share one schema between your server and React components.',
		start: 'Get started',
		features: [
			[
				'Progressive enhancement',
				'Start with a form that works without JavaScript. Add client-side validation when you need it.',
			],
			[
				'Type-safe by default',
				'Infer field names and values directly from your schema, from the server to your React components.',
			],
			[
				'Accessible by design',
				'Connect inputs, labels, and errors with helpers that handle IDs and ARIA attributes.',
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
		icon: (
			<>
				<path d="M1 5h30v22H1zM1 11h30M4 8h2m2 0h2m3 0h15" />
				<path d="M33 12v17H4" />
				<path stroke="var(--signal)" d="M10 19h12m-6-5v10M32 5h8m-4-4v8" />
			</>
		),
	},
	{
		to: '/api/react/useForm',
		icon: (
			<>
				<path d="M11 5H1v22h10m14 0h10V5H25M3 8v17m34-17v21H27" />
				<path
					fill="var(--signal)"
					stroke="none"
					d="M8 14h4v3h3v2h2v-3h3v-3h3v-3h3V8h4v5h-3v3h-3v3h-3v3h-3v3h-4v-3h-3v-3H8z"
				/>
			</>
		),
	},
	{
		to: '/accessibility',
		icon: (
			<>
				<path d="M1 9h36v18H1zM39 12v17H3M19 9V5h10V1h-6" />
				<path d="M4 13h30M4 17h30" strokeDasharray="3 2" />
				<path d="M4 22h4m21 0h5" />
				<path stroke="var(--signal)" strokeWidth="3" d="M10 21.5h17" />
			</>
		),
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
		<section id="the-gist" className="example shell">
			<div>
				<h2>{text.gist}</h2>
				<p>{text.example}</p>
				<Link to="/tutorial">
					{text.tutorial} <Arrow />
				</Link>
			</div>
			<Fence
				language="tsx"
				toolbar={
					<div className="schema-picker" role="group" aria-label={text.schema}>
						{(Object.keys(schemas) as Array<keyof typeof schemas>).map(
							(name) => (
								<button
									key={name}
									type="button"
									aria-pressed={library === name}
									onClick={() => setLibrary(name)}
								>
									{name}
								</button>
							),
						)}
					</div>
				}
			>
				{code}
			</Fence>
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
			<section className="hero shell">
				<div>
					<h1>
						{japanese ? 'React フォームを' : 'React forms,'}
						<br />
						{!japanese && 'the '}
						<span aria-hidden>&lt;</span>HTML<span aria-hidden>&gt;</span>
						{japanese ? ' らしく。' : ' way.'}
					</h1>
					<p>{text.intro}</p>
					<div className="hero-actions flex flex-wrap items-center gap-4">
						<Link to="/installation" className="get-started">
							{text.start}
							<Arrow />
						</Link>
						<div className="install-command">
							<span aria-hidden>$</span>
							<code>{command}</code>
							<CopyButton text={command} />
						</div>
					</div>
				</div>
				<img
					className="hero-art"
					src={computer}
					alt=""
					width="500"
					height="390"
				/>
			</section>
			<section className="features shell" id={japanese ? '特徴' : 'features'}>
				{features.map(({ to, icon }, index) => (
					<div key={to}>
						<svg
							viewBox="0 0 40 32"
							width="40"
							height="32"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
							shapeRendering="crispEdges"
							aria-hidden
						>
							{icon}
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
