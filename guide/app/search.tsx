import { useCallback, useEffect, useRef, useState } from 'react';
import { DocLink, useRootLoaderData } from '~/components';
import type { Menu } from '~/navigation';

export function Search({ menus }: { menus: Menu[] }) {
	const { language } = useRootLoaderData();
	const japanese = language.code === 'ja';
	const label = japanese ? 'ドキュメントを検索' : 'Search docs';
	const dialog = useRef<HTMLDialogElement>(null);
	const resultsRef = useRef<HTMLDivElement>(null);
	const openSearch = useCallback(() => {
		dialog.current?.showModal();
		resultsRef.current?.scrollTo(0, 0);
	}, []);
	const [query, setQuery] = useState('');
	const terms = query.toLowerCase().trim().split(/\s+/);
	const results = menus.flatMap((menu) =>
		menu.links
			.filter((link) =>
				terms.every((term) =>
					`${menu.title} ${link.title} ${link.to}`.toLowerCase().includes(term),
				),
			)
			.map((link) => ({ ...link, group: menu.title })),
	);

	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (
				event.key === '/' &&
				!event.metaKey &&
				!event.altKey &&
				!event.ctrlKey &&
				!dialog.current?.open &&
				event.target instanceof HTMLElement &&
				!event.target.closest('input, textarea, select, [contenteditable]')
			) {
				event.preventDefault();
				openSearch();
			}
		}
		document.addEventListener('keydown', onKeyDown);
		return () => document.removeEventListener('keydown', onKeyDown);
	}, [openSearch]);

	return (
		<>
			<button
				type="button"
				className="search-trigger"
				aria-label={label}
				onClick={openSearch}
			>
				<svg
					width="18"
					height="18"
					viewBox="0 0 18 18"
					fill="currentColor"
					shapeRendering="crispEdges"
					aria-hidden
				>
					<path
						fillRule="evenodd"
						d="M4 1h6v1h2v2h1v6h-1v2h-2v1H4v-1H2v-2H1V4h1V2h2zM4 3v1H3v6h1v1h6v-1h1V4h-1V3z"
					/>
					<path d="M10 10h3v2h2v2h2v3h-3v-2h-2v-2h-2z" />
				</svg>
				<span>{label}</span>
				<kbd>/</kbd>
			</button>
			<dialog
				ref={dialog}
				className="search-dialog"
				aria-label={label}
				onClose={() => setQuery('')}
				onClick={(event) => {
					if (event.target === dialog.current) dialog.current.close();
				}}
			>
				<div className="flex items-center gap-4 border-b p-3">
					<input
						type="search"
						placeholder={label}
						aria-label={label}
						value={query}
						onChange={(event) => setQuery(event.currentTarget.value)}
						onKeyDown={(event) => {
							if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
								event.preventDefault();
								dialog.current?.querySelector('a')?.click();
							}
						}}
					/>
					<button type="button" onClick={() => dialog.current?.close()}>
						{japanese ? '閉じる' : 'Close'}
					</button>
				</div>
				<div className="search-results" key={query} ref={resultsRef}>
					{results.length === 0 && (
						<p className="p-4" role="status">
							{japanese ? '該当するページがありません' : 'No matching pages'}
						</p>
					)}
					{results.map(({ to, title, group }) => (
						<DocLink key={to} to={to} onClick={() => dialog.current?.close()}>
							{title} <span>{group}</span>
						</DocLink>
					))}
				</div>
			</dialog>
		</>
	);
}
