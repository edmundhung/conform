import { data, Link } from 'react-router';
import type { Route } from './+types/_index';
import { CopyButton, useRootLoaderData } from '~/components';
import { Icon } from '~/icon';
import computer from '~/computer.svg';
import { TicketDemo } from '~/demo/form';
import { messages } from '~/demo/messages';
import { SeatDemo, SeatSetup } from '~/demo/seats';
import { checkTickets } from '~/demo/server';
import { socialMeta } from '~/social';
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
	const root = matches[0].loaderData;
	const japanese = root?.language.code === 'ja';
	return socialMeta({
		origin: root?.origin,
		title: japanese
			? 'Conform | React フォームを HTML らしく。'
			: 'Conform | React forms, the HTML way',
		description: japanese ? copy.ja.intro : copy.en.intro,
	});
};

const copy = {
	en: {
		intro:
			'Build resilient, type-safe React forms with the HTML you already know. Conform handles validation, error reporting and form state while letting the browser do what it does best.',
		start: 'Get started',
		tryDemo: 'Try it live',
		features: [
			[
				'HTML first',
				'Use native inputs without tracking every keystroke in React state. When you submit, Conform focuses the first field that needs attention.',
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
				'Shared validation',
				'Run the same schema in the browser and on the server. Add server-only checks for things like ticket availability.',
			],
		],
		gist: 'How it works.',
		example:
			'Explore a working example with your preferred framework and schema library.',
		customize: 'Two seats, one field.',
		challenge:
			'B3 is yours. Can a friend sit next to you in B4? Reveal the checkboxes without losing your picks.',
	},
	ja: {
		intro:
			'使い慣れた HTML で、エラーからの復帰が簡単な型安全な React フォームを作れます。ブラウザの標準機能を活かしながら、バリデーションやエラー通知、フォームの状態管理は Conform に任せられます。',
		start: 'はじめる',
		tryDemo: 'デモを試す',
		features: [
			[
				'HTML からはじめる',
				'HTML 標準の入力欄を使えば、キーを押すたびに React で値を管理する必要はありません。送信時にエラーがあると、Conform が最初の該当欄にフォーカスを移します。',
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
				'バリデーションの共有',
				'ブラウザとサーバーで同じスキーマを使えます。チケットの残り枚数の確認など、サーバー側だけで行うチェックも追加できます。',
			],
		],
		gist: '仕組みを見てみよう。',
		example:
			'お好きなフレームワークとスキーマライブラリを選んで、実際に動くサンプルを試してみましょう。',
		customize: '2つの座席、1つのフィールド。',
		challenge:
			'あなたは B3、友達は B4。隣同士で座れるでしょうか？ 選択したままチェックボックスを表示してみましょう。',
	},
};

const featureLinks = [
	'#the-gist',
	'/api/react/future/useForm',
	'/api/react/future/report',
] as const;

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
				{featureLinks.map((to, index) => (
					<div key={to}>
						<h2>
							<Link to={guideLink(to, japanese)}>
								{text.features[index][0]}
								<Icon name="arrow" />
							</Link>
						</h2>
						<p>{text.features[index][1]}</p>
					</div>
				))}
			</section>
			<section id="the-gist" className="example shell">
				<div className="demo-intro">
					<h2>{text.gist}</h2>
					<p>{text.example}</p>
				</div>
				<TicketDemo locale={locale} />
			</section>
			<section className="example shell seat-demo">
				<div className="demo-intro">
					<h2>{text.customize}</h2>
					<p>{text.challenge}</p>
				</div>
				<SeatDemo />
				<div className="seat-setup demo-intro">
					<p>
						{japanese
							? '同じ名前のチェックボックスを1つのフィールドとして検証できます。'
							: 'All 24 checkboxes share a name. Conform validates them as one field. Use '}
						<Link to={guideLink('/api/react/future/configureForms', japanese)}>
							<code>configureForms</code>
						</Link>
						{japanese
							? ' でフィールド名、初期値、エラーをコンポーネントの props にまとめれば、どのフォームでも1行で使えます。'
							: ' to define the props your seat picker needs once, then reuse it in any form.'}
					</p>
					<SeatSetup />
				</div>
			</section>
		</>
	);
}
