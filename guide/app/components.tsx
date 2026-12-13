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
import { Icon } from '~/icon';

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
			<Icon name={status === 'copied' ? 'check' : 'copy'} />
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
		<HeadingTag>
			{id ? (
				<DocLink to={`${search}#${id}`} className="heading-link">
					<span>{children}</span>
					<Icon name="hash" />
				</DocLink>
			) : (
				title
			)}
		</HeadingTag>
	);
}

function useVisibleSection(toc?: Menu) {
	const { hash } = useLocation();
	const [current, setCurrent] = React.useState<string>();

	useEffect(() => {
		if (!toc?.links.length) return;
		const sections = document.querySelectorAll('.markdown article > section');
		const root = document.documentElement;

		const update = () => {
			const top = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
			const bottom = window.innerHeight;
			const atEnd = Math.ceil(window.scrollY) >= root.scrollHeight - bottom;
			let largest = 0;
			let next: string | undefined;

			for (const section of sections) {
				const rect = section.getBoundingClientRect();
				const visible = Math.min(rect.bottom, bottom) - Math.max(rect.top, top);
				if (visible <= 0) continue;

				const to = `#${section.id}`;
				const aligned = Math.round(rect.top) === Math.round(top);
				if (to === hash && (aligned || (atEnd && rect.top > top))) {
					next = to;
					break;
				}
				if (visible > largest || (atEnd && window.scrollY > 0)) {
					largest = visible;
					next = to;
				}
			}
			setCurrent(next);
		};

		const observer = new ResizeObserver(update);
		sections.forEach((section) => observer.observe(section));
		window.addEventListener('scroll', update);
		window.addEventListener('resize', update);
		return () => {
			observer.disconnect();
			window.removeEventListener('scroll', update);
			window.removeEventListener('resize', update);
		};
	}, [toc, hash]);

	return current;
}

function PageOutline() {
	const { toc } = usePageLoaderData() ?? {};
	const { language } = useRootLoaderData();
	const { search } = useLocation();
	const current = useVisibleSection(toc);
	useRevealPage(current);

	if (!toc?.links.length) return null;

	return (
		<ul
			className="page-outline"
			aria-label={language.code === 'ja' ? 'このページの内容' : 'On this page'}
		>
			{toc.links.map(({ title, to }) => (
				<li key={to}>
					<DocLink
						to={`${search}${to}`}
						aria-current={to === current ? 'location' : undefined}
					>
						{title}
					</DocLink>
				</li>
			))}
		</ul>
	);
}

function NavigationLinks({
	links,
	root = false,
}: {
	links: Menu['links'];
	root?: boolean;
}) {
	const { pathname } = useLocation();

	return (
		<ul className="nav-pages">
			{links.map(({ title, to }) => {
				const active = to === pathname;
				return (
					<li key={to}>
						<DocLink to={to} aria-current={active ? 'page' : undefined}>
							{root && <Icon name="file" />}
							{title}
						</DocLink>
						{active && <PageOutline />}
					</li>
				);
			})}
		</ul>
	);
}

function NavigationGroup({ group }: { group: Group }) {
	return (
		<section>
			<h2>
				<Icon name="folder" />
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

function useRevealPage(current?: string) {
	useSafeLayoutEffect(() => {
		const nav = document.getElementById('docs-pages');
		const active = nav?.querySelector('a[aria-current="page"]');
		if (!nav || !active) return;
		const target = current
			? nav.querySelector('a[aria-current="location"]')
			: active;

		const reveal = () => {
			if (!nav.clientHeight) return;
			const panel = nav.getBoundingClientRect();
			const item = active.parentElement?.getBoundingClientRect();
			const group = active.closest('section');
			const style = getComputedStyle(nav);
			const headingHeight = parseFloat(style.scrollPaddingTop) || 0;
			const top = panel.top + (group ? headingHeight : 0);
			const bottom =
				panel.bottom - (parseFloat(style.scrollPaddingBottom) || 0);

			const link =
				item && item.height <= bottom - top
					? item
					: (target ?? active).getBoundingClientRect();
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
	}, [current]);
}

export function MainNavigation({
	section,
	chapter,
	page,
}: {
	section: Section;
	chapter?: string;
	page?: string;
}) {
	const location = useLocation();
	const { language } = useRootLoaderData();
	const detailsRef = useRef<HTMLDetailsElement>(null);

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
			<details key={location.key} ref={detailsRef} className="menu-bar">
				<summary aria-controls="docs-pages">
					<Icon name="menu" />
					<span className="sr-only">
						{language.code === 'ja' ? 'メニュー' : 'Menu'}:{' '}
					</span>
					{chapter && <span className="menu-chapter">{chapter}</span>}
					<span className="menu-page">{page}</span>
				</summary>
			</details>
			<nav id="docs-pages" key={section.title} aria-label={section.title}>
				<NavigationLinks links={section.links} root />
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
