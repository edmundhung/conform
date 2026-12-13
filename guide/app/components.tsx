import type { RenderableTreeNodes } from '@markdoc/markdoc';
import { renderers } from '@markdoc/markdoc';
import {
	Link as RouterLink,
	type LinkProps,
	useLocation,
	useResolvedPath,
	useRouteLoaderData,
} from 'react-router';
import * as React from 'react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import ReactSyntaxHighlighter from 'react-syntax-highlighter/dist/esm/prism-light';
import tsx from 'react-syntax-highlighter/dist/esm/languages/prism/tsx';
import css from 'react-syntax-highlighter/dist/esm/languages/prism/css';
import type { loader as rootLoader } from '~/root';
import type { loader as pageLoader } from '~/routes/$';
import type { Group, Menu, Section } from '~/navigation';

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

export const CurrentSection = React.createContext<Section['id']>('api');

export function DocLink(props: LinkProps) {
	const section = React.useContext(CurrentSection);
	const { pathname } = useResolvedPath(props.to, { relative: props.relative });
	return (
		<RouterLink
			{...props}
			state={pathname === '/installation' ? { section } : undefined}
		/>
	);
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
			sandbox="allow-forms allow-modals allow-popups allow-presentation allow-same-origin allow-scripts"
		/>
	);
}

export function Aside({ children }: { children: React.ReactNode }) {
	return <aside className="hidden">{children}</aside>;
}

export function Arrow() {
	return (
		<svg
			viewBox="0 0 16 16"
			width="16"
			height="16"
			fill="currentColor"
			shapeRendering="crispEdges"
			aria-hidden
		>
			<path d="M1 7h10V6H9V4H7V2h3v2h2v2h2v1h1v2h-1v1h-2v2h-2v2H7v-2h2v-2h2V9H1z" />
		</svg>
	);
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
				viewBox="0 0 18 18"
				fill="currentColor"
				shapeRendering="crispEdges"
				aria-hidden
			>
				{status === 'copied' ? (
					<path
						fill="var(--accent)"
						d="M1 8h3v2h2v1h1V9h2V7h2V5h2V3h4v3h-2v2h-2v2h-2v2H9v2H5v-2H3v-2H1z"
					/>
				) : (
					<path
						fillRule="evenodd"
						d="M1 1h11v3h-2V3H3v7h1v2H1zM6 6h11v11H6zM8 8v7h7V8z"
					/>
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
				key={code}
				language={language}
				useInlineStyles={false}
				showLineNumbers={multiline}
				wrapLongLines={!multiline && language === 'sh'}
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
		<details>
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
	const { search } = useLocation();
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
				<DocLink to={`${search}#${id}`} className="heading-link">
					{children} <span aria-hidden>#</span>
				</DocLink>
			) : (
				title
			)}
		</HeadingTag>
	);
}

function NavigationLinks({ links }: { links: Menu['links'] }) {
	const location = useLocation();

	return (
		<ul>
			{links.map((link) => (
				<li key={link.to}>
					<DocLink
						to={link.to}
						aria-current={link.to === location.pathname ? 'page' : undefined}
					>
						{link.title}
					</DocLink>
				</li>
			))}
		</ul>
	);
}

function NavigationGroup({ group }: { group: Group }) {
	return (
		<section>
			<h2>
				<svg
					width="16"
					height="14"
					viewBox="0 0 16 14"
					fill="currentColor"
					shapeRendering="crispEdges"
					aria-hidden
				>
					<path
						fillRule="evenodd"
						d="M0 1h7v1h1v1h7v2h1v8H1v-1H0zM1 2v3h13V4H7V3H6V2zM1 6v5h13V6z"
					/>
				</svg>
				{group.title}
			</h2>
			{'categories' in group ? (
				<div className="nav-categories">
					{group.categories.map((category) => (
						<div key={category.title}>
							<h3>{category.title}</h3>
							<NavigationLinks links={category.links} />
						</div>
					))}
				</div>
			) : (
				<NavigationLinks links={group.links} />
			)}
		</section>
	);
}

export function MainNavigation({ section }: { section: Section }) {
	const location = useLocation();
	const { language } = useRootLoaderData();
	const detailsRef = useRef<HTMLDetailsElement>(null);
	const navRef = useRef<HTMLElement>(null);

	useSafeLayoutEffect(() => {
		if (detailsRef.current) {
			detailsRef.current.open = false;
		}
	}, [location]);

	useSafeLayoutEffect(() => {
		const nav = navRef.current;
		const active = nav?.querySelector('a[aria-current]');
		if (!nav || !active) return;

		const reveal = () => {
			if (!nav.clientHeight) return;
			const panel = nav.getBoundingClientRect();
			const link = active.getBoundingClientRect();
			const group = active.closest('section');
			const style = getComputedStyle(nav);
			const headingHeight = parseFloat(style.scrollPaddingTop) || 0;
			const top = panel.top + (group ? headingHeight : 0);
			const bottom =
				panel.bottom - (parseFloat(style.scrollPaddingBottom) || 0);

			if (link.top < top || link.bottom > bottom) {
				const start = group?.getBoundingClientRect().top ?? link.top;
				nav.scrollTop +=
					link.bottom - start <= bottom - panel.top
						? start - panel.top
						: link.top - top - (bottom - top - link.height) / 2;
			}
		};
		reveal();
		const observer = new ResizeObserver(reveal);
		observer.observe(nav);
		return () => observer.disconnect();
	}, [location.pathname, section]);

	return (
		<div
			className="docs-sidebar"
			onKeyDown={(event) => {
				if (event.key === 'Escape' && detailsRef.current?.open) {
					detailsRef.current.open = false;
					detailsRef.current.querySelector('summary')?.focus();
				}
			}}
		>
			<details ref={detailsRef} name="docs-navigation">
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
			<nav key={section.title} ref={navRef} aria-label={section.title}>
				<NavigationLinks links={section.links} />
				{section.groups.map((group) => (
					<NavigationGroup key={group.title} group={group} />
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
	const { search } = useLocation();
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
		.replace(/\.md(?=[?#]|$)/, '')
		// Remove leading './' to make relative path compatible with Remix
		.replace(/^\.\//, '../');

	return (
		<DocLink
			className={className}
			to={to.startsWith('#') ? `${search}${to}` : to}
			title={title}
			prefetch="intent"
			relative="path"
		>
			{children}
		</DocLink>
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
