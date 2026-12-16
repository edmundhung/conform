import { memo, useState } from 'react';
import createElement from 'react-syntax-highlighter/dist/esm/create-element';
import { Fence, SyntaxHighlighter } from '~/components';
import { Icon } from '~/icon';
import {
	frameworks,
	schemas,
	ticketExample,
	type Framework,
	type Library,
} from './examples';
import { messages } from './messages';

const copy = {
	en: {
		code: 'Example code',
		tabs: { form: 'Form', schema: 'Schema', server: 'Server', page: 'Page' },
		framework: 'Framework',
		library: 'Schema library',
		show: 'Show full example',
		hide: 'Show overview',
	},
	ja: {
		code: 'サンプルコード',
		tabs: {
			form: 'フォーム',
			schema: 'スキーマ',
			server: 'サーバー',
			page: 'ページ',
		},
		framework: 'フレームワーク',
		library: 'スキーマライブラリ',
		show: 'コード全体を表示',
		hide: '折りたたむ',
	},
};

const highlights = {
	initial: /useForm\(schema/,
	email: /email:|fields\.email\.errors/,
	tickets: /tickets:|fields\.tickets\.errors/,
	server: /lastResult,\s*$|fields\.tickets\.errors/,
	success: /lastResult,\s*$/,
};

type Highlight = keyof typeof highlights;
type Locale = keyof typeof copy;
type FileName = keyof typeof copy.en.tabs;

export function Snippet({
	children,
	highlight,
}: {
	children: string;
	highlight?: RegExp;
}) {
	const lines = children.split('\n');
	return (
		<SyntaxHighlighter
			language="tsx"
			useInlineStyles={false}
			wrapLines={!!highlight}
			renderer={({ rows, ...props }) =>
				rows.map((node, key) => {
					const marked = highlight
						? highlight.test(lines[key])
						: /^(useForm|textFieldProps)$/.test(
								String(node.children?.[0]?.value).trim(),
							);
					const content = createElement({ node, key, ...props });
					return marked ? <mark key={key}>{content}</mark> : content;
				})
			}
		>
			{children}
		</SyntaxHighlighter>
	);
}

export const TicketCode = memo(function TicketCode({
	locale,
	highlight,
}: {
	locale: Locale;
	highlight: Highlight;
}) {
	const text = copy[locale];
	const [framework, setFramework] = useState<Framework>('React Router');
	const [library, setLibrary] = useState<Library>('Zod');
	const [tab, setTab] = useState<FileName | null>(null);
	const { schema, preview, files } = ticketExample(
		framework,
		library,
		messages[locale],
	);

	return (
		<div className="demo-code" role="group" aria-label={text.code}>
			<div className="code-bar stack-bar">
				<div className="stack-picker">
					<select
						aria-label={text.framework}
						value={framework}
						onChange={({ currentTarget }) => {
							setFramework(currentTarget.value as Framework);
							if (tab === 'page' || tab === 'schema') setTab('form');
						}}
					>
						{Object.keys(frameworks).map((name) => (
							<option key={name}>{name}</option>
						))}
					</select>
					<span aria-hidden>+</span>
					<select
						aria-label={text.library}
						value={library}
						onChange={({ currentTarget }) => {
							setLibrary(currentTarget.value as Library);
							if (tab === 'form' || tab === 'page') setTab('schema');
						}}
					>
						{Object.keys(schemas).map((name) => (
							<option key={name}>{name}</option>
						))}
					</select>
				</div>
				<noscript>{`${framework} + ${library}`}</noscript>
				<button
					type="button"
					className="toggle-code"
					aria-expanded={!!tab}
					onClick={() => setTab(tab ? null : 'form')}
				>
					<Icon name={tab ? 'minus' : 'plus'} />
					{tab ? text.hide : text.show}
				</button>
			</div>
			{tab ? (
				<Fence
					language="tsx"
					toolbar={
						<div className="source-picker" role="group" aria-label={text.code}>
							{(Object.keys(files) as FileName[]).map(
								(name) =>
									files[name] && (
										<button
											type="button"
											key={name}
											aria-pressed={tab === name}
											onClick={() => setTab(name)}
										>
											{text.tabs[name]}
										</button>
									),
							)}
						</div>
					}
				>
					{files[tab] ?? files.form}
				</Fence>
			) : (
				<div className="demo-preview" key={`${framework}-${library}`}>
					<Snippet highlight={highlights[highlight]}>{schema}</Snippet>
					<Snippet highlight={highlights[highlight]}>{preview}</Snippet>
				</div>
			)}
		</div>
	);
});
