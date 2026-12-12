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
				strokeWidth="1.5"
				aria-hidden
			>
				{status === 'copied' ? (
					<path d="m3 10 5 5 9-10" />
				) : (
					<>
						<rect x="7" y="7" width="10" height="10" rx="1.5" />
						<path d="M13 5v-.5A1.5 1.5 0 0 0 11.5 3h-7A1.5 1.5 0 0 0 3 4.5v7A1.5 1.5 0 0 0 4.5 13H5" />
					</>
				)}
			</svg>
			<span role="status">{status !== 'idle' && labels[status]}</span>
		</button>
	);
}

export function Fence({
	language,
	children,
}: {
	language: string;
	children: string;
}): React.ReactNode {
	const code = children.trim();

	return (
		<div className="code-block">
			<CopyButton text={code} />
			<ReactSyntaxHighlighter
				language={language}
				useInlineStyles={false}
				showLineNumbers={code.includes('\n')}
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

	return (
		<HeadingTag id={id}>
			{id ? (
				<RouterLink to={`#${id}`} className="heading-link">
					{children} <span aria-hidden>#</span>
				</RouterLink>
			) : (
				children
			)}
		</HeadingTag>
	);
}

export function MainNavigation({ menus }: { menus: Menu[] }) {
	const location = useLocation();
	const { language } = useRootLoaderData();
	const detailsRef = useRef<HTMLDetailsElement>(null);
	const currentPage = menus.reduce((result, menu) => {
		if (!result) {
			const link = menu.links.find((link) => link.to === location.pathname);

			if (link) {
				return `${menu.title} / ${link.title}`;
			}
		}

		return result;
	}, '');

	useSafeLayoutEffect(() => {
		if (detailsRef.current) {
			detailsRef.current.open = false;
		}
	}, [location]);

	return (
		<div className="docs-sidebar">
			<details ref={detailsRef}>
				<summary>
					{currentPage || (language.code === 'ja' ? 'メニュー' : 'Menu')}
				</summary>
			</details>
			<Navigation
				menus={menus}
				label={language.code === 'ja' ? 'ドキュメント' : 'Documentation'}
			/>
		</div>
	);
}

export function Navigation({ menus, label }: { menus: Menu[]; label: string }) {
	const { pathname, search, hash } = useLocation();

	return (
		<nav aria-label={label}>
			{menus.map((nav) => (
				<div key={nav.title}>
					<h2>{nav.title}</h2>
					<ul>
						{nav.links.map((link) => (
							<li key={link.to}>
								<RouterLink
									to={link.to}
									aria-current={
										link.to === pathname
											? 'page'
											: link.to === pathname + search + hash
												? 'location'
												: undefined
									}
								>
									{link.title}
								</RouterLink>
							</li>
						))}
					</ul>
				</div>
			))}
		</nav>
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
