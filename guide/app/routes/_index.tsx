import { useState } from 'react';
import { data, Link } from 'react-router';
import type { Route } from './+types/_index';
import { CopyButton, Fence, useRootLoaderData } from '~/components';
import { Icon } from '~/icon';
import computer from '~/computer.svg';
import {
	type Framework,
	type Library,
	formExample,
	frameworks,
	libraries,
	schemas,
	serverExample,
} from '~/demo/examples';
import { TicketForm } from '~/demo/form';
import { messages } from '~/demo/messages';
import { checkTickets } from '~/demo/server';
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
			'Enter 6 tickets, then leave the field to see an error. Change it to 4 and watch the error clear as you type. Submit to check availability, then try 2 to finish.',
		code: 'Example code',
		tabs: { form: 'Form', schema: 'Schema', server: 'Server' },
		framework: 'Framework',
		library: 'Schema library',
		show: 'Show full component',
		hide: 'Show less',
		more: 'Beyond the basics.',
		tutorial: 'Follow the tutorial',
		chromeDocs: 'Chrome docs',
		patterns: [
			['Dynamic fields', 'Add a name field for each guest.'],
			[
				'Multi-step forms',
				'Keep the ticket count as you move on to guest details.',
			],
			['Custom controls', 'Use a custom switch to opt in to event reminders.'],
			[
				'WebMCP for agents',
				'In supported browsers, an agent can fill in the form for you to review.',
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
			'6 枚と入力して入力欄からフォーカスを外すとエラーが表示されます。4 枚に直すとすぐにエラーが消えます。送信して残り枚数を確認し、次に 2 枚で予約してみましょう。',
		code: 'サンプルコード',
		tabs: { form: 'フォーム', schema: 'スキーマ', server: 'サーバー' },
		framework: 'フレームワーク',
		library: 'スキーマライブラリ',
		show: 'コンポーネント全体を表示',
		hide: '折りたたむ',
		more: 'さらに詳しく。',
		tutorial: 'チュートリアルへ',
		chromeDocs: 'Chrome ドキュメント',
		patterns: [
			['動的なフィールド', '参加者の人数に合わせて氏名欄を追加できます。'],
			[
				'複数ステップのフォーム',
				'参加者情報の入力に進んでも、選んだチケットの枚数を保持できます。',
			],
			[
				'カスタムコントロール',
				'独自のスイッチでイベントのリマインダーをオンにできます。',
			],
			[
				'WebMCP とエージェント',
				'対応ブラウザでは、AI エージェントが入力した予約内容を自分で確認して送信できます。',
			],
		],
	},
};

const features = [
	{
		to: '#the-gist',
		icon: (
			<>
				<path d="M12 8H9v3H6v3H3v4h3v3h3v3h3M28 8h3v3h3v3h3v4h-3v3h-3v3h-3" />
				<path
					stroke="var(--signal)"
					strokeWidth="3"
					d="M24 4v5h-2v5h-2v4h-2v5h-2v5"
				/>
			</>
		),
	},
	{
		to: '/api/react/future/useForm',
		icon: (
			<>
				<path d="M20 10v12M5 22v-6h30v6M1 22h8v7H1zM16 22h8v7h-8zM31 22h8v7h-8z" />
				<path stroke="var(--signal)" d="M14 3h12v7H14z" />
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

const patterns = [
	{
		reference: 'useIntent',
		to: '/api/react/future/useIntent',
		icon: (
			<>
				<path d="M1 3h4v4H1zM9 5h21M1 13h4v4H1zM9 15h15M1 23h4v4H1zM9 25h10" />
				<path stroke="var(--signal)" d="M27 24h12m-6-6v12" />
			</>
		),
	},
	{
		reference: 'PreserveBoundary',
		to: '/api/react/future/PreserveBoundary#examples',
		icon: (
			<>
				<path d="M1 3h24v18H1zM5 7h9M5 11h15M5 15h11M7 25h22V7m-16 22h20V11" />
				<path stroke="var(--signal)" d="M18 7h3m13 21h6" />
			</>
		),
	},
	{
		reference: 'useControl',
		to: '/api/react/future/useControl#example',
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

function Illustration({ children }: { children: React.ReactNode }) {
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

const tabs = ['form', 'schema', 'server'] as const;

function Example({ locale }: { locale: keyof typeof copy }) {
	const text = copy[locale];
	const [tab, setTab] = useState<(typeof tabs)[number]>('form');
	const [framework, setFramework] = useState<Framework>('React Router');
	const [library, setLibrary] = useState<Library>('Zod');
	const [expanded, setExpanded] = useState(false);
	const code = {
		form: formExample(framework, messages[locale], expanded),
		schema: schemas[library],
		server: serverExample(framework, library, messages[locale]),
	};

	return (
		<section id="the-gist" className="example shell">
			<div className="demo-intro">
				<h2>{text.gist}</h2>
				<p>{text.example}</p>
				<TicketForm text={messages[locale]} />
			</div>
			<div className="demo-code">
				<Fence
					language="tsx"
					toolbar={
						<>
							<div
								className="source-picker"
								role="group"
								aria-label={text.code}
							>
								{tabs.map((name) => (
									<button
										key={name}
										type="button"
										aria-pressed={name === tab}
										onClick={() => setTab(name)}
									>
										{text.tabs[name]}
									</button>
								))}
							</div>
							<div className="stack-picker">
								<select
									aria-label={text.framework}
									value={framework}
									onChange={({ currentTarget }) => {
										setFramework(frameworks[currentTarget.selectedIndex]);
										if (tab === 'schema') setTab('form');
									}}
								>
									{frameworks.map((name) => (
										<option key={name}>{name}</option>
									))}
								</select>
								<span aria-hidden>+</span>
								<select
									aria-label={text.library}
									value={library}
									onChange={({ currentTarget }) => {
										setLibrary(libraries[currentTarget.selectedIndex]);
										if (tab === 'form') setTab('schema');
									}}
								>
									{libraries.map((name) => (
										<option key={name}>{name}</option>
									))}
								</select>
							</div>
						</>
					}
				>
					{code[tab]}
				</Fence>
				{tab === 'form' && (
					<button
						type="button"
						className="toggle-code"
						aria-expanded={expanded}
						onClick={() => setExpanded(!expanded)}
					>
						<Icon name={expanded ? 'minus' : 'plus'} />
						{expanded ? text.hide : text.show}
					</button>
				)}
			</div>
		</section>
	);
}

function guideLink(path: string, japanese: boolean) {
	if (
		japanese &&
		path.startsWith('/api/') &&
		!path.startsWith('/api/react/future/useControl')
	) {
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
				<div className="hero-intro">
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
							{text.tryDemo} <Icon name="arrow" />
						</a>
					</p>
					<div className="hero-actions">
						<Link to="/overview" className="get-started">
							{text.start}
							<Icon name="arrow" />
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
						<Illustration>{icon}</Illustration>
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
			<section className="patterns shell">
				<h2>{text.more}</h2>
				<ul>
					{patterns.map(({ to, icon, reference }, index) => (
						<li key={to}>
							<Illustration>{icon}</Illustration>
							<h3>{text.patterns[index][0]}</h3>
							<p>{text.patterns[index][1]}</p>
							<Link to={guideLink(to, japanese)}>
								{reference ?? text.chromeDocs}{' '}
								<Icon name={reference ? 'arrow' : 'external'} />
							</Link>
						</li>
					))}
				</ul>
				<Link className="tutorial" to="/tutorial">
					{text.tutorial} <Icon name="arrow" />
				</Link>
			</section>
		</>
	);
}
