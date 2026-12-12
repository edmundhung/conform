import type { RenderableTreeNodes } from '@markdoc/markdoc';
import { renderers } from '@markdoc/markdoc';
import {
	Link as RouterLink,
	useLocation,
	useRouteLoaderData,
} from 'react-router';
import * as React from 'react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import ReactSyntaxHighlighter from 'react-syntax-highlighter/dist/esm/prism-light';
import tsx from 'react-syntax-highlighter/dist/esm/languages/prism/tsx';
import css from 'react-syntax-highlighter/dist/esm/languages/prism/css';
import type { loader as rootLoader } from '~/root';
import type { loader as pageLoader } from '~/routes/$';

export interface Menu {
	title: string;
	links: Array<{
		title: string;
		to: string;
	}>;
}

const useSafeLayoutEffect =
	typeof document === 'undefined' ? useEffect : useLayoutEffect;

ReactSyntaxHighlighter.registerLanguage('tsx', tsx);
ReactSyntaxHighlighter.registerLanguage('css', css);

export function useRootLoaderData() {
	return useRouteLoaderData<typeof rootLoader>('root')!;
}

export function usePageLoaderData() {
	return useRouteLoaderData<typeof pageLoader>('routes/$');
}

export function Sandbox({
	title,
	src,
	children,
}: {
	title: string;
	src: string;
	children: React.ReactNode;
}) {
	const { owner, repo, ref } = useRootLoaderData();
	const [hydrated, setHydrated] = React.useState(false);

	React.useEffect(() => {
		setHydrated(true);
	}, []);

	if (!hydrated) {
		return children;
	}

	const url = new URL(
		`https://codesandbox.io/embed/github/${owner}/${repo}/tree/${ref}${src}`,
	);

	url.searchParams.set('editorsize', '60');

	return (
		<iframe
			title={title}
			src={url.toString()}
			className="min-h-[70vh] my-6 w-full aspect-[16/9] border rounded"
			sandbox="allow-forms allow-modals allow-popups allow-presentation allow-same-origin allow-scripts"
		/>
	);
}

export function Aside({ children }: { children: React.ReactNode }) {
	return <aside className="hidden">{children}</aside>;
}

export function CopyButton({ text }: { text: string }) {
	const { language } = useRootLoaderData();
	const [status, setStatus] = React.useState<'idle' | 'copied' | 'error'>(
		'idle',
	);
	const labels =
		language.code === 'ja'
			? {
					idle: 'コピー',
					copied: 'コピーしました',
					error: 'コピーできませんでした',
				}
			: { idle: 'Copy', copied: 'Copied!', error: 'Could not copy' };

	useEffect(() => {
		if (status !== 'idle') {
			const timer = window.setTimeout(() => setStatus('idle'), 2000);
			return () => window.clearTimeout(timer);
		}
	}, [status]);

	return (
		<button
			type="button"
			className="copy-button"
			aria-label={labels.idle}
			title={labels.idle}
			onClick={async () => {
				try {
					await navigator.clipboard.writeText(text);
					setStatus('copied');
				} catch {
					setStatus('error');
				}
			}}
		>
			<svg
				width="18"
				height="18"
				viewBox="0 0 20 20"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.6"
				aria-hidden
			>
				{status === 'copied' ? (
					<path d="m3 10 5 5 9-10" />
				) : (
					<path d="M7 7h10v10H7zM13 5V3H3v10h2" />
				)}
			</svg>
			<span role="status">{status !== 'idle' && labels[status]}</span>
		</button>
	);
}

export function Fence({
	language,
	children,
	toolbar,
}: {
	language: string;
	children: string;
	toolbar?: React.ReactNode;
}): React.ReactNode {
	const code = children.trim();
	const multiline = code.includes('\n');

	return (
		<div className="code-block">
			{multiline || toolbar ? (
				<div className="code-bar">
					{toolbar ?? language}
					<CopyButton key={code} text={code} />
				</div>
			) : (
				<CopyButton text={code} />
			)}
			<ReactSyntaxHighlighter
				language={language}
				useInlineStyles={false}
				showLineNumbers={multiline}
			>
				{code}
			</ReactSyntaxHighlighter>
		</div>
	);
}

export function Details({
	summary,
	children,
}: {
	summary: string;
	children: React.ReactNode;
}) {
	return (
		<details className="border rounded p-4 my-6">
			<summary>{summary}</summary>
			{children}
		</details>
	);
}

export function Heading({
	id,
	level,
	children,
}: {
	id?: string;
	level: number;
	children: React.ReactNode;
}) {
	const HeadingTag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
	const title =
		level === 1 && typeof children === 'string'
			? children
					.split(/(?<=[a-z])(?=[A-Z])|(?<=_)/)
					.flatMap((word, index) =>
						index ? [<wbr key={index} />, word] : [word],
					)
			: children;

	return (
		<HeadingTag id={id}>
			{id ? (
				<RouterLink to={`#${id}`} className="heading-link">
					{children} <span aria-hidden>#</span>
				</RouterLink>
			) : (
				title
			)}
		</HeadingTag>
	);
}

export function MainNavigation({
	menus,
	chapter,
}: {
	menus: Menu[];
	chapter?: Menu;
}) {
	const location = useLocation();
	const { language } = useRootLoaderData();
	const detailsRef = useRef<HTMLDetailsElement>(null);

	useSafeLayoutEffect(() => {
		if (detailsRef.current) {
			detailsRef.current.open = false;
		}
	}, [location]);

	return (
		<div className="docs-sidebar">
			<details ref={detailsRef}>
				<summary>
					<svg
						width="16"
						height="16"
						viewBox="0 0 16 16"
						fill="currentColor"
						aria-hidden
					>
						<path d="M1 2h14v2H1zm0 5h14v2H1zm0 5h14v2H1z" />
					</svg>
					{language.code === 'ja' ? 'メニュー' : 'Menu'}
				</summary>
			</details>
			<nav
				aria-label={language.code === 'ja' ? 'ドキュメント' : 'Documentation'}
			>
				{menus.map((nav) => (
					<details
						key={nav.title}
						open={
							nav === chapter ||
							!nav.links[0].to.startsWith('/api/') ||
							nav.links[0].to === '/api/react/useForm'
						}
					>
						<summary>
							<svg
								width="16"
								height="14"
								viewBox="0 0 16 14"
								fill="none"
								stroke="currentColor"
								strokeWidth="1.4"
								aria-hidden
							>
								<path d="M1 12.5v-11h5l2 2h7v9zM1 6h14" />
							</svg>
							{nav.title}
						</summary>
						<ul>
							{nav.links.map((link) => (
								<li key={link.to}>
									<RouterLink
										to={link.to}
										aria-current={
											link.to === location.pathname ? 'page' : undefined
										}
									>
										{link.title}
									</RouterLink>
								</li>
							))}
						</ul>
					</details>
				))}
			</nav>
		</div>
	);
}

export function Link({
	href,
	className = 'underline',
	title,
	children,
}: {
	href: string;
	className?: string;
	title?: string;
	children: React.ReactNode;
}) {
	const origin = 'https://conform.guide';
	const url = href.startsWith(origin) ? href.replace(origin, '') : href;

	if (
		url.startsWith('https://') ||
		url.startsWith('http://') ||
		url.startsWith('//')
	) {
		return (
			<a className={className} href={url} title={title}>
				{children}
			</a>
		);
	}

	const to = url
		// Remove markdown file extension
		.replace(/\.md$/, '')
		// Remove leading './' to make relative path compatible with Remix
		.replace(/^\.\//, '../');

	return (
		<RouterLink
			className={className}
			to={to}
			title={title}
			prefetch="intent"
			relative="path"
		>
			{children}
		</RouterLink>
	);
}

export function Markdown({ content }: { content: RenderableTreeNodes }) {
	return (
		<section className="markdown">
			{renderers.react(content, React, {
				components: {
					Aside,
					Sandbox,
					Details,
					Fence,
					Heading,
					Link,
				},
			})}
		</section>
	);
}
