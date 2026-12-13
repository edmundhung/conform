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
				<>
					Infer field names and value types from your schema. Standard Schema
					works out of the box. Use{' '}
					<Link to="/api/react/future/configureForms">configureForms</Link> for
					any other schema.
				</>,
			],
			[
				'Client and server together',
				'Run the same schema in the browser and on the server. Add server-only checks for things like ticket availability.',
			],
		],
		gist: 'Try it yourself.',
		example: (
			<>
				Enter 6 tickets and leave the field to test the schema’s limit of 5. Now
				submit 4 to check availability on the server. One line displays both
				errors: <code>fields.tickets.errors</code>.
			</>
		),
		code: 'Example code',
		tabs: { form: 'Form', schema: 'Schema', server: 'Server' },
		framework: 'Framework',
		library: 'Schema library',
		show: 'Show full component',
		hide: 'Show less',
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
				<>
					スキーマからフィールド名や値の型を推論できます。Standard Schema
					には標準で対応し、それ以外のスキーマも{' '}
					<Link to="https://conform.guide/api/react/future/configureForms">
						configureForms
					</Link>{' '}
					で使えます。
				</>,
			],
			[
				'クライアントとサーバーの連携',
				'ブラウザとサーバーで同じスキーマを使えます。チケットの残り枚数の確認など、サーバー側だけで行うチェックも追加できます。',
			],
		],
		gist: '試してみよう。',
		example: (
			<>
				6 枚と入力して入力欄からフォーカスを外すと、スキーマの上限の 5
				枚を超えているためエラーが出ます。次に 4
				枚で送信すると、サーバーが残り枚数を確認します。どちらのエラーも{' '}
				<code>fields.tickets.errors</code> の 1 行で表示できます。
			</>
		),
		code: 'サンプルコード',
		tabs: { form: 'フォーム', schema: 'スキーマ', server: 'サーバー' },
		framework: 'フレームワーク',
		library: 'スキーマライブラリ',
		show: 'コンポーネント全体を表示',
		hide: '折りたたむ',
	},
};

const features = [
	{ to: '#the-gist', icon: 'form' },
	{ to: '/api/react/future/useForm', icon: 'schema' },
	{ to: '/api/react/future/report', icon: 'server' },
] as const;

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
	if (japanese && path.startsWith('/api/')) {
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
						<Link to="/tutorial" className="get-started">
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
						<Icon name={icon} />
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
		</>
	);
}
