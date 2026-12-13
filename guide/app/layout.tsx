import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import {
	CurrentSection,
	DocLink,
	useRootLoaderData,
	usePageLoaderData,
	MainNavigation,
} from '~/components';
import { Icon } from '~/icon';
import {
	getSearchMenus,
	getNavigation,
	navigation,
	type Section,
} from '~/navigation';
import { Search } from '~/search';
import logo from '~/logo.svg';

const indexPages: Partial<Record<string, Section['id']>> = {
	'docs/overview.md': 'guides',
	'docs/installation.md': 'api',
};

function Header({ current }: { current?: Section }) {
	const { owner, repo, language } = useRootLoaderData();
	const japanese = language.code === 'ja';
	const sections = navigation[language.code];

	return (
		<header className="site-header">
			<div className="shell">
				<Link to="/" className="brand">
					<img src={logo} width="172" height="32" alt="Conform" />
				</Link>
				<nav className="header-nav" aria-label={japanese ? 'メイン' : 'Main'}>
					{sections.map((section) => (
						<Link
							key={section.title}
							to={section.links[0].to}
							replace={section === current ? undefined : false}
							aria-current={section === current ? 'true' : undefined}
						>
							{section.title}
						</Link>
					))}
				</nav>
				<div className="header-tools">
					<Search menus={getSearchMenus(sections, current?.id ?? 'api')} />
					<a href={`https://github.com/${owner}/${repo}`} aria-label="GitHub">
						<svg
							viewBox="0 0 24 24"
							width="22"
							height="22"
							fill="currentColor"
							aria-hidden
						>
							<path d="M12 .7a11.6 11.6 0 0 0-3.67 22.6c.58.1.79-.25.79-.56v-2.16c-3.23.7-3.91-1.38-3.91-1.38-.53-1.35-1.29-1.7-1.29-1.7-1.05-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.03 1.78 2.71 1.27 3.37.98.1-.75.4-1.27.74-1.56-2.58-.3-5.29-1.29-5.29-5.74 0-1.27.45-2.31 1.2-3.12-.12-.3-.52-1.48.11-3.08 0 0 .98-.31 3.19 1.19a11 11 0 0 1 5.8 0c2.22-1.5 3.19-1.19 3.19-1.19.63 1.6.23 2.78.11 3.08a4.5 4.5 0 0 1 1.2 3.12c0 4.46-2.72 5.44-5.3 5.73.42.36.79 1.06.79 2.15v3.19c0 .31.21.67.8.56A11.6 11.6 0 0 0 12 .7Z" />
						</svg>
					</a>
				</div>
			</div>
		</header>
	);
}

export function Guide({ children }: { children: React.ReactNode }) {
	const { owner, repo, ref, language } = useRootLoaderData();
	const { file, toc } = usePageLoaderData() ?? {};
	const location = useLocation();
	const [hydrated, setHydrated] = useState(false);
	useEffect(() => {
		setHydrated(true);
	}, []);

	const japanese = language.code === 'ja';
	const sections = navigation[language.code];
	const installationSection =
		hydrated && location.state?.section === 'guides' ? 'guides' : 'api';
	const { section, chapter, previous, next } =
		getNavigation(sections, location.pathname, installationSection) ?? {};
	const outline = japanese ? 'このページの内容' : 'On this page';

	return (
		<CurrentSection value={section?.id ?? 'api'}>
			<a href="#main" className="skip-link">
				{japanese ? '本文へ移動' : 'Skip to content'}
			</a>
			<Header current={section} />
			{file ? (
				<div className="docs-layout shell">
					<MainNavigation section={section ?? sections[0]} />
					<div className="chapter-bar">
						<span>{chapter?.title}</span>
						{toc && toc.links.length > 0 && (
							<details
								key={location.key}
								name="docs-navigation"
								className="page-links"
								onBlur={(event) => {
									if (!event.currentTarget.contains(event.relatedTarget))
										event.currentTarget.open = false;
								}}
								onKeyDown={(event) => {
									if (event.key === 'Escape') {
										event.currentTarget.open = false;
										event.currentTarget.querySelector('summary')?.focus();
									}
								}}
							>
								<summary>{outline}</summary>
								<nav aria-label={outline}>
									{toc.links.map(({ to, title }) => (
										<DocLink
											key={to}
											to={`${location.search}${to}`}
											aria-current={
												hydrated && location.hash === to
													? 'location'
													: undefined
											}
										>
											{title}
										</DocLink>
									))}
								</nav>
							</details>
						)}
					</div>
					<main id="main" className="reader" data-index={indexPages[file]}>
						{children}
						<a
							className="edit-link"
							href={`https://github.com/${owner}/${repo}/edit/${ref}/${file}`}
						>
							{japanese ? 'このページを編集' : 'Edit this page'}{' '}
							<Icon name="external" />
						</a>
						<nav
							className="page-turns"
							aria-label={japanese ? '前後のページ' : 'Previous and next pages'}
						>
							{previous && (
								<DocLink to={previous.to} rel="prev">
									<span>
										<Icon name="arrow" /> {japanese ? '前へ' : 'Previous'}
									</span>
									{previous.title}
								</DocLink>
							)}
							{next && (
								<DocLink to={next.to} rel="next">
									<span>
										{japanese ? '次へ' : 'Next'} <Icon name="arrow" />
									</span>
									{next.title}
								</DocLink>
							)}
						</nav>
					</main>
				</div>
			) : (
				<main id="main">{children}</main>
			)}
			<footer className="shell site-footer">
				<span>© {new Date().getFullYear()} Edmund Hung</span>
				<a href={`https://github.com/${owner}/${repo}`}>
					GitHub <Icon name="external" />
				</a>
			</footer>
		</CurrentSection>
	);
}
