import { getFormProps, getInputProps, useForm } from '@conform-to/react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import type { Route } from './+types/_index';
import { Arrow, CopyButton, Fence, useRootLoaderData } from '~/components';
import computer from '~/computer.svg';
import zod from '~/demo/zod.ts?raw';
import valibot from '~/demo/valibot.ts?raw';
import yup from '~/demo/yup.ts?raw';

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
			'Build accessible React forms that work before JavaScript loads. Share one schema between the browser and server.',
		start: 'Get started',
		tryDemo: 'Try it live',
		features: [
			[
				'Type-safe fields',
				'Conform infers field names and values from your schema. Rename a field and TypeScript flags the old name.',
			],
			[
				'Your choice of schema',
				'Use Zod, Valibot, or Yup to turn form data into typed values. Switch libraries without rewriting your inputs.',
			],
			[
				'WebMCP for agents',
				'Add two HTML attributes so agents in supported browsers can fill out the same form your visitors use.',
			],
		],
		gist: 'Try it live.',
		example:
			'Validate the ticket count to see a string become a number. Try 6, then fix it to watch the error clear.',
		tickets: 'Tickets',
		validate: 'Validate',
		hint: '1 to 5 tickets per person.',
		range: 'Enter a whole number from 1 to 5.',
		loading: 'Loading validator…',
		noScript: 'Enable JavaScript to try the live example.',
		tool: 'Validate a sample ticket count from 1 to 5 without booking anything.',
		unavailable: 'Could not load the validator. Refresh the page to try again.',
		show: 'Show full example',
		hide: 'Show less',
		tutorial: 'Follow the tutorial',
		schema: 'Schema library',
	},
	ja: {
		intro:
			'Conform は、Web 標準に基づいて HTML フォームを段階的に強化する、React のための型安全なフォームバリデーションライブラリです。',
		start: 'はじめる',
		tryDemo: 'デモを試す',
		features: [
			[
				'型安全なフィールド',
				'フィールド名と値の型をスキーマから推論します。名前を変更すると、修正が必要な箇所を TypeScript が教えてくれます。',
			],
			[
				'選べるスキーマ',
				'Zod、Valibot、Yup でフォームデータを型付きの値に変換できます。ライブラリを切り替えても、入力欄はそのままです。',
			],
			[
				'WebMCP とエージェント',
				'HTML 属性を 2 つ追加するだけで、対応ブラウザでは AI エージェントもユーザーと同じフォームに入力できます。',
			],
		],
		gist: '試してみよう。',
		example:
			'HTML フォームの文字列がスキーマによって数値に変換されます。6 を入力してエラーも確認してみましょう。',
		tickets: 'チケットの枚数',
		validate: '確認する',
		hint: 'お一人様 1〜5 枚まで。',
		range: '1 から 5 までの整数を入力してください。',
		loading: '読み込み中…',
		noScript: 'デモを試すには JavaScript を有効にしてください。',
		tool: 'チケットの枚数が 1 から 5 までかを確認する例です。予約は行いません。',
		unavailable: '読み込めませんでした。ページを再読み込みしてください。',
		show: 'コード全体を表示',
		hide: '折りたたむ',
		tutorial: 'チュートリアルへ',
		schema: 'スキーマライブラリ',
	},
};

const features = [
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
		to: '#the-gist',
		icon: (
			<>
				<path d="M1 5h30v22H1zM1 11h30M4 8h2m2 0h2m3 0h15M33 12v17H4" />
				<path d="M12 15H9v3H7v2h2v3h3m8 0h3v-3h2v-2h-2v-3h-3" />
				<path stroke="var(--signal)" d="M32 5h8m-4-4v8M14 19h4" />
			</>
		),
	},
	{
		to: 'https://developer.chrome.com/docs/ai/webmcp/declarative-api',
		icon: (
			<>
				<path d="M5 9h28v18H5zM35 12v17H8M1 15v7m38-7v7M19 5v4M14 23h10" />
				<path
					stroke="var(--signal)"
					strokeWidth="4"
					d="M13 14v5m12-5v5M19 1v5"
				/>
			</>
		),
	},
];

const schemas = {
	Zod: { code: zod, load: () => import('~/demo/zod') },
	Valibot: { code: valibot, load: () => import('~/demo/valibot') },
	Yup: { code: yup, load: () => import('~/demo/yup') },
};

type Library = keyof typeof schemas;
type Validator = Awaited<ReturnType<(typeof schemas)[Library]['load']>>;

function TicketForm({ library }: { library: Library }) {
	const { language } = useRootLoaderData();
	const text = language.code === 'ja' ? copy.ja : copy.en;
	const [loaded, setLoaded] = useState<{
		library: Library;
		validator: Validator | null;
	}>();
	const validator = loaded?.library === library ? loaded.validator : undefined;
	const [result, setResult] = useState<number>();
	const [form, { tickets }] = useForm({
		defaultValue: { tickets: 2 },
		shouldValidate: validator ? 'onInput' : 'onSubmit',
		onValidate: validator?.onValidate,
		onSubmit(event, { submission }) {
			event.preventDefault();
			if (submission?.status === 'success') {
				setResult(submission.value.tickets);
			}
		},
	});
	const tool = { toolname: 'validateTickets', tooldescription: text.tool };

	useEffect(() => {
		let active = true;
		setResult(undefined);
		schemas[library].load().then(
			(module) => active && setLoaded({ library, validator: module }),
			() => active && setLoaded({ library, validator: null }),
		);
		return () => {
			active = false;
		};
	}, [library]);

	return (
		<form
			{...getFormProps(form)}
			{...(validator && tool)}
			onSubmitCapture={(event) => event.preventDefault()}
			className="ticket-form"
		>
			<label htmlFor={tickets.id}>{text.tickets}</label>
			<fieldset disabled={!validator}>
				<input
					{...getInputProps(tickets, { type: 'number' })}
					min={1}
					max={5}
					required
					onInput={() => setResult(undefined)}
				/>
				<button type="submit" className="get-started">
					{text.validate} <Arrow />
				</button>
			</fieldset>
			<div role="status" id={tickets.errorId}>
				<noscript>{text.noScript}</noscript>
				{validator === undefined ? (
					<span className="loading">{text.loading}</span>
				) : validator === null ? (
					<span>{text.unavailable}</span>
				) : tickets.errors ? (
					<span>{text.range}</span>
				) : result !== undefined ? (
					<code>
						{JSON.stringify(tickets.value)} <b>string</b> <Arrow /> {result}{' '}
						<b>number</b>
					</code>
				) : (
					text.hint
				)}
			</div>
		</form>
	);
}

function Example() {
	const { language } = useRootLoaderData();
	const text = language.code === 'ja' ? copy.ja : copy.en;
	const [library, setLibrary] = useState<Library>('Zod');
	const [expanded, setExpanded] = useState(false);
	const schema = schemas[library].code.trim().replaceAll('\t', '  ');
	const code = `import { useState } from 'react';
import { useForm, getFormProps, getInputProps } from '@conform-to/react';
${schema}

export default function TicketForm() {
  const [result, setResult] = useState<number>();
  const [form, { tickets }] = useForm({
    defaultValue: { tickets: 2 },
    shouldValidate: 'onInput',
    onValidate,
    onSubmit(event, { submission }) {
      event.preventDefault();
      if (submission?.status === 'success') {
        setResult(submission.value.tickets);
      }
    },
  });

  const tool = {
    toolname: 'validateTickets',
    tooldescription: 'Validate a ticket count from 1 to 5.',
  };

  return (
    <form {...getFormProps(form)} {...tool}>
      <label htmlFor={tickets.id}>Tickets</label>
      <input
        {...getInputProps(tickets, { type: 'number' })}
        min={1} max={5} required
        onInput={() => setResult(undefined)}
      />
      <button>Validate</button>
      <div role="status" id={tickets.errorId}>
        {tickets.errors ?? (result !== undefined && (
          <code>{JSON.stringify(tickets.value)} string → {result} number</code>
        ))}
      </div>
    </form>
  );
}`;

	return (
		<section id="the-gist" className="example shell">
			<div>
				<h2>{text.gist}</h2>
				<p>{text.example}</p>
				<TicketForm library={library} />
				<Link to="/tutorial">
					{text.tutorial} <Arrow />
				</Link>
			</div>
			<div className="demo-code">
				<Fence
					language="tsx"
					toolbar={
						<div
							className="schema-picker"
							role="group"
							aria-label={text.schema}
						>
							{(Object.keys(schemas) as Library[]).map((name) => (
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
					}
				>
					{expanded ? code : schema}
				</Fence>
				<button
					type="button"
					className="toggle-code"
					aria-expanded={expanded}
					onClick={() => setExpanded(!expanded)}
				>
					<span aria-hidden>{expanded ? '−' : '+'}</span>
					{expanded ? text.hide : text.show}
				</button>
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
			<section className="hero shell">
				<div>
					<h1>
						{japanese ? 'React フォームを' : 'React forms,'}
						<br />
						{!japanese && 'the '}
						<span aria-hidden>&lt;</span>HTML<span aria-hidden>&gt;</span>
						{japanese ? ' らしく。' : ' way.'}
					</h1>
					<p>
						{text.intro}{' '}
						<a href="#the-gist">
							{text.tryDemo} <Arrow />
						</a>
					</p>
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
