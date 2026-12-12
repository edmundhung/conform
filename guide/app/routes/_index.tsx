import { useState } from 'react';
import { Link } from 'react-router';
import type { Route } from './+types/_index';
import { CopyButton, Fence, useRootLoaderData } from '~/components';
import hiker from '~/hiker.svg';
import wordmark from '~/wordmark.svg';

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
			'Build type-safe forms with native HTML. Share one validation schema between your server and React components.',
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
		icon: (
			<>
				<path d="M3 5h6v1h2v2h1V5h2V3h3V2h6v6h-1v2h-2v2h-6v2h-1v4h3v1h2v2h2v1H4v-1h2v-2h2v-1h3v-4H6v-1H4v-2H2V9H1V5z" />
				<path
					fill="#8bac52"
					d="M3 7h5v1h2v2h1v2H6v-1H5V9H3zm11-1h2V5h2V4h3v3h-1v2h-2v1h-4z"
				/>
				<path fill="#df9250" d="M8 20h8v1H8z" />
				<path fill="#e6eb97" d="M4 7h4v1H4zm14-3h3v1h-3z" />
			</>
		),
	},
	{
		to: '/api/react/useForm',
		icon: (
			<>
				<path d="M3 4h5V3h2V2h4v1h2v1h5v11h-2v3h-2v2h-2v1h-2v1h-2v-1H9v-1H7v-2H5v-3H3z" />
				<path
					fill="#f7ba59"
					d="M5 6h4V5h2V4h2v1h2v1h4v8h-2v3h-2v1h-2v1h-2v-1H9v-1H7v-3H5z"
				/>
				<path fill="#ffe5a0" d="M5 6h4V5h2V4h1v14H9v-1H7v-3H5z" />
				<path d="M7 11h2v1h1v1h1v-2h2V9h2V8h2v3h-2v2h-2v2h-3v-1H8v-1H7z" />
			</>
		),
	},
	{
		to: '/accessibility',
		icon: (
			<>
				<path d="M1 7h2V5h2V4h5v1h1v1h2V5h1V4h5v1h2v2h2v7h-2v2h-2v2h-3v2h-2v2h-4v-2H8v-2H5v-2H3v-2H1z" />
				<path
					fill="#ea865b"
					d="M3 8h2V6h4v1h1v1h4V7h1V6h4v2h2v5h-2v2h-2v1h-2v2h-2v2h-2v-2H9v-2H7v-1H5v-2H3z"
				/>
				<path fill="#ffcca3" d="M5 8h3v1H6v2H5z" />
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
				<div className="hero-copy shell">
					<h1>
						<span className="sr-only">Conform: </span>
						<img
							className="hero-logo"
							src={wordmark}
							width="220"
							height="43"
							alt=""
						/>
						{japanese ? (
							'React フォームを HTML らしく。'
						) : (
							<>
								React forms, <em>the HTML way.</em>
							</>
						)}
					</h1>
					<p>{text.intro}</p>
					<div className="hero-actions flex justify-center items-center gap-4">
						<Link to="/installation" className="get-started">
							{text.start}
							<svg
								viewBox="0 0 16 16"
								width="16"
								height="16"
								fill="currentColor"
								aria-hidden
							>
								<path d="M1 7h10V6H9V4H7V2h3v2h2v2h2v1h1v2h-1v1h-2v2h-2v2H7v-2h2v-2h2V9H1z" />
							</svg>
						</Link>
						<div className="install-command">
							<span aria-hidden>$</span>
							<code>{command}</code>
							<CopyButton text={command} />
						</div>
					</div>
				</div>
				<div className="hero-art" aria-hidden>
					<img className="hiker" src={hiker} alt="" width="40" height="40" />
				</div>
			</section>
			<section className="features shell" id={japanese ? '特徴' : 'features'}>
				{features.map(({ to, icon }, index) => (
					<div key={to}>
						<svg
							viewBox="0 0 24 24"
							shapeRendering="crispEdges"
							width="42"
							height="42"
							fill="currentColor"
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
