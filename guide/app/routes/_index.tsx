import { useState } from 'react';
import { data, Link } from 'react-router';
import type { Route } from './+types/_index';
import { Arrow, CopyButton, Fence, useRootLoaderData } from '~/components';
import computer from '~/computer.svg';
import { TicketForm } from '~/demo/form';
import formSource from '~/demo/form.tsx?raw';
import { messages } from '~/demo/messages';
import { ticketPrice } from '~/demo/schema';
import schemaSource from '~/demo/schema.ts?raw';
import { checkTickets } from '~/demo/server';
import serverSource from '~/demo/server.ts?raw';
import { getMetadata } from '~/util';

export const headers: Route.HeadersFunction = ({
	actionHeaders,
	errorHeaders,
}) =>
	actionHeaders.has('Cache-Control') || errorHeaders
		? new Headers({ 'Cache-Control': 'no-store' })
		: {
				'Cache-Control': 'public, max-age=60',
				'Cloudflare-CDN-Cache-Control': 'max-age=3600',
			};

export async function action({ request, context }: Route.ActionArgs) {
	const { language } = getMetadata(context);
	const text = language.code === 'ja' ? messages.ja : messages.en;
	const result = checkTickets(await request.formData(), text);

	return data(result, { headers: { 'Cache-Control': 'no-store' } });
}

export const meta: Route.MetaFunction = ({ matches }) => {
	const japanese = matches[0].loaderData?.language.code === 'ja';
	return [
		{
			title: japanese
				? 'Conform | React フォームを HTML らしく。'
				: 'Conform | React forms, the HTML way',
		},
		{ name: 'description', content: japanese ? copy.ja.intro : copy.en.intro },
	];
};

const copy = {
	en: {
		intro:
			'Conform is a type-safe form library for React. Use native HTML inputs and share validation between browser and server, without managing every field in React state.',
		start: 'Get started',
		tryDemo: 'Try it live',
		features: [
			[
				'HTML first',
				'Start with a form that submits before JavaScript loads. Add instant feedback and live updates when React takes over.',
			],
			[
				'Types from your schema',
				'Conform infers field names and submission types from Zod, Valibot, or any library that implements Standard Schema.',
			],
			[
				'Client and server together',
				'Check the format of an email in the browser and whether it’s taken on the server. Both errors appear next to the same input.',
			],
		],
		gist: 'Try it yourself.',
		example:
			'Enter 6 tickets to see an instant error. Submit 4 to check availability on the server, then try 2 to complete the reservation.',
		code: 'Example code',
		tabs: ['React', 'Schema', 'Server'],
		show: 'Show full component',
		hide: 'Show less',
		more: 'Beyond the basics.',
		tutorial: 'Follow the tutorial',
		guides: [
			['Dynamic fields', 'Add, remove, and reorder items in a list.'],
			['Multi-step forms', 'Keep values as you move between steps.'],
			['Custom controls', 'Connect your own components to native forms.'],
			[
				'WebMCP for agents',
				'Let agents fill out the same form in supported browsers.',
			],
		],
	},
	ja: {
		intro:
			'Conform は React のための型安全なフォームライブラリです。HTML 標準の入力欄を使い、クライアントとサーバーでバリデーションを共有できます。入力のたびに React で値を管理する必要はありません。',
		start: 'はじめる',
		tryDemo: 'デモを試す',
		features: [
			[
				'HTML からはじめる',
				'JavaScript の読み込み前でも送信できるフォームに、React で入力時のエラー表示やリアルタイムの更新を加えられます。',
			],
			[
				'スキーマから型を推論',
				'Zod や Valibot などの Standard Schema 対応スキーマを useForm に渡すと、フィールド名や送信する値の型を推論できます。',
			],
			[
				'クライアントとサーバーの連携',
				'メールアドレスの形式はブラウザで、登録済みかどうかはサーバーで確認。どちらのエラーも同じ入力欄のそばに表示できます。',
			],
		],
		gist: '試してみよう。',
		example:
			'6 枚と入力してブラウザでのエラーを確認しましょう。次に 4 枚で送信するとサーバーが残り枚数を確認します。2 枚なら予約できます。',
		code: 'サンプルコード',
		tabs: ['React', 'スキーマ', 'サーバー'],
		show: 'コンポーネント全体を表示',
		hide: '折りたたむ',
		more: 'さらに詳しく。',
		tutorial: 'チュートリアルへ',
		guides: [
			['動的なフィールド', 'リストの項目を追加、削除、並べ替えできます。'],
			[
				'複数ステップのフォーム',
				'ステップを移動しても入力した値を保持できます。',
			],
			[
				'カスタムコントロール',
				'独自のコンポーネントを HTML フォームと連携できます。',
			],
			[
				'WebMCP とエージェント',
				'対応ブラウザでは AI エージェントも同じフォームに入力できます。',
			],
		],
	},
};

const features = [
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
		to: '/api/react/future/useForm',
		icon: (
			<>
				<path d="M11 5H1v22h10m14 0h10V5H25M3 8v17h8M37 8v21H27" />
				<path
					fill="var(--signal)"
					stroke="none"
					d="M8 14h4v3h3v2h2v-3h3v-3h3v-3h3V8h4v5h-3v3h-3v3h-3v3h-3v3h-4v-3h-3v-3H8z"
				/>
			</>
		),
	},
	{
		to: '/api/react/future/report',
		icon: (
			<>
				<path d="M1 6h16v13H1zM5 23h8m-4-4v4M24 6h15v8H24zM24 18h15v8H24zM27 10h3m-3 12h3" />
				<path stroke="var(--signal)" d="M9 26v3h11V3h11v3m2 4h3m-3 12h3" />
			</>
		),
	},
];

const guides = [
	{
		to: '/api/react/future/useIntent',
		icon: (
			<>
				<path d="M1 3h4v4H1zM9 5h21M1 13h4v4H1zM9 15h15M1 23h4v4H1zM9 25h10" />
				<path stroke="var(--signal)" d="M27 24h12m-6-6v12" />
			</>
		),
	},
	{
		to: '/api/react/future/PreserveBoundary',
		icon: (
			<>
				<path d="M1 3h24v18H1zM5 7h9M5 11h15M5 15h11M7 25h22V7m-16 22h20V11" />
				<path stroke="var(--signal)" d="M18 7h3m13 21h6" />
			</>
		),
	},
	{
		to: '/api/react/future/useControl',
		icon: (
			<>
				<path d="M1 8h7m10 0h19M8 3h10v10H8zM1 23h20m10 0h6" />
				<path stroke="var(--signal)" d="M21 18h10v10H21z" />
			</>
		),
	},
	{
		to: 'https://developer.chrome.com/docs/ai/webmcp/declarative-api',
		icon: (
			<>
				<path d="M5 9h28v18H5zM35 12v17H8M1 15v7m38-7v7M19 1v5M14 23h10" />
				<path
					stroke="var(--signal)"
					strokeWidth="4"
					d="M13 14v5m12-5v5M19 1v5"
				/>
			</>
		),
	},
];

function Icon({ children }: { children: React.ReactNode }) {
	return (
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
			{children}
		</svg>
	);
}

const sources = [formSource, schemaSource, serverSource].map((code) =>
	code.trim().replaceAll('\t', '  '),
);

function Example({ locale }: { locale: keyof typeof copy }) {
	const text = copy[locale];
	const [tab, setTab] = useState(0);
	const [expanded, setExpanded] = useState(false);
	const preview = `const { form, fields } = useForm(schema, {
  lastResult,
  shouldValidate: 'onInput',
});
const { email, tickets } = fields;
const total = useFormData(form.id, (data) =>
  Number(data.get(tickets.name)) * ${ticketPrice},
);

return (
  <form method="post" {...form.props}>
    <input type="email" name={email.name} />
    {email.errors}
    <input type="number" name={tickets.name} />
    {tickets.errors}
    <output>\${total}</output>
    <button>${messages[locale].reserve}</button>
  </form>
);`;

	return (
		<section id="the-gist" className="example shell">
			<div>
				<h2>{text.gist}</h2>
				<p>{text.example}</p>
				<TicketForm text={messages[locale]} />
			</div>
			<div className="demo-code" data-expanded={expanded}>
				<Fence
					language="tsx"
					toolbar={
						<div className="source-picker" role="group" aria-label={text.code}>
							{text.tabs.map((name, index) => (
								<button
									key={name}
									type="button"
									aria-pressed={index === tab}
									onClick={() => {
										setTab(index);
										setExpanded(false);
									}}
								>
									{name}
								</button>
							))}
						</div>
					}
				>
					{tab === 0 && !expanded ? preview : sources[tab]}
				</Fence>
				{tab === 0 && (
					<button
						type="button"
						className="toggle-code"
						aria-expanded={expanded}
						onClick={() => setExpanded(!expanded)}
					>
						<span aria-hidden>{expanded ? '−' : '+'}</span>
						{expanded ? text.hide : text.show}
					</button>
				)}
			</div>
		</section>
	);
}

function guideLink(path: string, japanese: boolean) {
	if (japanese && path.startsWith('/api/') && !path.endsWith('/useControl')) {
		return `https://conform.guide${path}`;
	}
	return path;
}

export default function Index() {
	const { language } = useRootLoaderData();
	const japanese = language.code === 'ja';
	const locale = japanese ? 'ja' : 'en';
	const text = copy[locale];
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
						<Icon>{icon}</Icon>
						<h2>
							<Link to={guideLink(to, japanese)}>
								{text.features[index][0]}
							</Link>
						</h2>
						<p>{text.features[index][1]}</p>
					</div>
				))}
			</section>
			<Example locale={locale} />
			<section className="more-guides shell">
				<h2>{text.more}</h2>
				<div>
					{guides.map(({ to, icon }, index) => (
						<Link key={to} to={guideLink(to, japanese)}>
							<Icon>{icon}</Icon>
							<div>
								<h3>
									{text.guides[index][0]} <Arrow />
								</h3>
								<p>{text.guides[index][1]}</p>
							</div>
						</Link>
					))}
				</div>
				<Link className="tutorial" to="/tutorial">
					{text.tutorial} <Arrow />
				</Link>
			</section>
		</>
	);
}
