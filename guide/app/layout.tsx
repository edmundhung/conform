import { Link, useLocation } from 'react-router';
import {
	Arrow,
	type Menu,
	useRootLoaderData,
	usePageLoaderData,
	MainNavigation,
} from '~/components';
import { Search } from '~/search';
import { ThemePicker } from '~/theme';
import logo from '~/logo.svg';
import { allLanguages, getLanguage } from '~/util';

const menus: { [code: string]: Menu[] } = {
	en: [
		{
			title: 'Getting Started',
			links: [
				{ title: 'Overview', to: '/overview' },
				{ title: 'Installation', to: '/installation' },
				{ title: 'Tutorial', to: '/tutorial' },
				{ title: 'Upgrading to v1', to: '/upgrading-v1' },
				{ title: 'GitHub', to: 'https://github.com/edmundhung/conform' },
			],
		},
		{
			title: 'Guides',
			links: [
				{ title: 'Validation', to: '/validation' },
				{ title: 'Nested object and Array', to: '/complex-structures' },
				{ title: 'Intent button', to: '/intent-button' },
				{ title: 'Accessibility', to: '/accessibility' },
				{ title: 'Checkbox and Radio Group', to: '/checkbox-and-radio-group' },
				{ title: 'File Upload', to: '/file-upload' },
			],
		},
		{
			title: 'Integration',
			links: [
				{ title: 'UI Libraries', to: '/integration/ui-libraries' },
				{ title: 'React Router', to: '/integration/react-router' },
				{ title: 'Next.js', to: '/integration/nextjs' },
			],
		},
		{
			title: 'API Reference',
			links: [
				{ title: 'useForm', to: '/api/react/useForm' },
				{ title: 'useField', to: '/api/react/useField' },
				{ title: 'useFormMetadata', to: '/api/react/useFormMetadata' },
				{ title: 'useInputControl', to: '/api/react/useInputControl' },
				{ title: 'FormProvider', to: '/api/react/FormProvider' },
				{ title: 'FormStateInput', to: '/api/react/FormStateInput' },
			],
		},
		{
			title: 'Future APIs',
			links: [
				{ title: 'useForm', to: '/api/react/future/useForm' },
				{ title: 'useFormData', to: '/api/react/future/useFormData' },
				{ title: 'useFormMetadata', to: '/api/react/future/useFormMetadata' },
				{ title: 'useField', to: '/api/react/future/useField' },
				{ title: 'useControl', to: '/api/react/future/useControl' },
				{ title: 'useIntent', to: '/api/react/future/useIntent' },
				{ title: 'parseSubmission', to: '/api/react/future/parseSubmission' },
				{ title: 'report', to: '/api/react/future/report' },
				{ title: 'getFieldValue', to: '/api/react/future/getFieldValue' },
				{ title: 'configureForms', to: '/api/react/future/configureForms' },
				{ title: 'isDirty', to: '/api/react/future/isDirty' },
				{ title: 'BaseControl', to: '/api/react/future/BaseControl' },
				{ title: 'FormProvider', to: '/api/react/future/FormProvider' },
				{
					title: 'PreserveBoundary',
					to: '/api/react/future/PreserveBoundary',
				},
				{ title: 'defineIntent', to: '/api/react/future/defineIntent' },
				{
					title: 'defineCustomState',
					to: '/api/react/future/defineCustomState',
				},
				{
					title: 'resolveSubmission',
					to: '/api/react/future/resolveSubmission',
				},
				{ title: 'memoize', to: '/api/react/future/memoize' },
			],
		},
		{
			title: 'Future APIs (Zod Schema)',
			links: [
				{ title: 'coerceFormValue', to: '/api/zod/future/coerceFormValue' },
				{ title: 'coerceStructure', to: '/api/zod/future/coerceStructure' },
				{
					title: 'configureCoercion',
					to: '/api/zod/future/configureCoercion',
				},
				{ title: 'formatResult', to: '/api/zod/future/formatResult' },
				{ title: 'getConstraints', to: '/api/zod/future/getConstraints' },
				{ title: 'isSchema', to: '/api/zod/future/isSchema' },
			],
		},
		{
			title: 'Future APIs (Valibot Schema)',
			links: [
				{ title: 'coerceFormValue', to: '/api/valibot/future/coerceFormValue' },
				{ title: 'coerceStructure', to: '/api/valibot/future/coerceStructure' },
				{
					title: 'configureCoercion',
					to: '/api/valibot/future/configureCoercion',
				},
				{ title: 'formatResult', to: '/api/valibot/future/formatResult' },
				{ title: 'getConstraints', to: '/api/valibot/future/getConstraints' },
				{ title: 'isSchema', to: '/api/valibot/future/isSchema' },
			],
		},
		{
			title: 'Utilities',
			links: [
				{ title: 'getFormProps', to: '/api/react/getFormProps' },
				{ title: 'getFieldsetProps', to: '/api/react/getFieldsetProps' },
				{ title: 'getInputProps', to: '/api/react/getInputProps' },
				{ title: 'getSelectProps', to: '/api/react/getSelectProps' },
				{ title: 'getTextareaProps', to: '/api/react/getTextareaProps' },
				{ title: 'getCollectionProps', to: '/api/react/getCollectionProps' },
			],
		},
		{
			title: 'Zod Schema',
			links: [
				{ title: 'parseWithZod', to: '/api/zod/parseWithZod' },
				{ title: 'coerceFormValue', to: '/api/zod/coerceFormValue' },
				{ title: 'getZodConstraint', to: '/api/zod/getZodConstraint' },
				{ title: 'conformZodMessage', to: '/api/zod/conformZodMessage' },
			],
		},
		{
			title: 'Valibot Schema',
			links: [
				{ title: 'parseWithValibot', to: '/api/valibot/parseWithValibot' },
				{ title: 'coerceFormValue', to: '/api/valibot/coerceFormValue' },
				{
					title: 'getValibotConstraint',
					to: '/api/valibot/getValibotConstraint',
				},
				{
					title: 'conformValibotMessage',
					to: '/api/valibot/conformValibotMessage',
				},
			],
		},
		{
			title: 'Yup Schema',
			links: [
				{ title: 'parseWithYup', to: '/api/yup/parseWithYup' },
				{ title: 'getYupConstraint', to: '/api/yup/getYupConstraint' },
			],
		},
	],
	ja: [
		{
			title: 'はじめに',
			links: [
				{ title: '概要', to: '/overview' },
				{ title: 'インストール', to: '/installation' },
				{ title: 'チュートリアル', to: '/tutorial' },
				{ title: 'v1 へのアップグレード', to: '/upgrading-v1' },
				{ title: 'GitHub', to: 'https://github.com/edmundhung/conform' },
			],
		},
		{
			title: 'ガイド',
			links: [
				{ title: 'バリデーション', to: '/validation' },
				{ title: 'ネストされたオブジェクトと配列', to: '/complex-structures' },
				{ title: 'インテントボタン', to: '/intent-button' },
				{ title: 'アクセシビリティ', to: '/accessibility' },
				{
					title: 'チェックボックスとラジオグループ',
					to: '/checkbox-and-radio-group',
				},
				{ title: 'ファイルのアップロード', to: '/file-upload' },
			],
		},
		{
			title: 'インテグレーション',
			links: [
				{ title: 'UI ライブラリ', to: '/integration/ui-libraries' },
				{ title: 'React Router', to: '/integration/react-router' },
				{ title: 'Next.js', to: '/integration/nextjs' },
			],
		},
		{
			title: 'API リファレンス',
			links: [
				{ title: 'useForm', to: '/api/react/useForm' },
				{ title: 'useField', to: '/api/react/useField' },
				{ title: 'useFormMetadata', to: '/api/react/useFormMetadata' },
				{ title: 'useInputControl', to: '/api/react/useInputControl' },
				{ title: 'FormProvider', to: '/api/react/FormProvider' },
				{ title: 'FormStateInput', to: '/api/react/FormStateInput' },
			],
		},
		{
			title: 'Future APIs',
			links: [
				{ title: 'useControl', to: '/api/react/future/useControl' },
				{ title: 'useFormData', to: '/api/react/future/useFormData' },
				{ title: 'isDirty', to: '/api/react/future/isDirty' },
			],
		},
		{
			title: 'ユーティリティ',
			links: [
				{ title: 'getFormProps', to: '/api/react/getFormProps' },
				{ title: 'getFieldsetProps', to: '/api/react/getFieldsetProps' },
				{ title: 'getInputProps', to: '/api/react/getInputProps' },
				{ title: 'getSelectProps', to: '/api/react/getSelectProps' },
				{ title: 'getTextareaProps', to: '/api/react/getTextareaProps' },
				{ title: 'getCollectionProps', to: '/api/react/getCollectionProps' },
			],
		},
		{
			title: 'Zod スキーマ',
			links: [
				{ title: 'parseWithZod', to: '/api/zod/parseWithZod' },
				{ title: 'coerceFormValue', to: '/api/zod/coerceFormValue' },
				{ title: 'getZodConstraint', to: '/api/zod/getZodConstraint' },
				{ title: 'conformZodMessage', to: '/api/zod/conformZodMessage' },
			],
		},
		{
			title: 'Valibot スキーマ',
			links: [
				{ title: 'parseWithValibot', to: '/api/valibot/parseWithValibot' },
				{ title: 'coerceFormValue', to: '/api/valibot/coerceFormValue' },
				{
					title: 'getValibotConstraint',
					to: '/api/valibot/getValibotConstraint',
				},
				{
					title: 'conformValibotMessage',
					to: '/api/valibot/conformValibotMessage',
				},
			],
		},
		{
			title: 'Yup スキーマ',
			links: [
				{ title: 'parseWithYup', to: '/api/yup/parseWithYup' },
				{ title: 'getYupConstraint', to: '/api/yup/getYupConstraint' },
			],
		},
	],
};

function Header({ chapter }: { chapter?: Menu }) {
	const { owner, repo, language } = useRootLoaderData();
	const location = useLocation();
	const japanese = language.code === 'ja';
	const currentSection = location.pathname.startsWith('/api/')
		? '/api/react/useForm'
		: location.pathname.startsWith('/integration/')
			? '/validation'
			: chapter?.links[0].to;
	const links = [
		{ title: japanese ? 'ドキュメント' : 'Docs', to: '/overview' },
		{ title: japanese ? 'ガイド' : 'Guides', to: '/validation' },
		{
			title: japanese ? 'API リファレンス' : 'API Reference',
			to: '/api/react/useForm',
		},
	];

	return (
		<header className="site-header">
			<div className="shell flex items-center">
				<Link to="/" className="brand">
					<img src={logo} width="172" height="32" alt="Conform" />
				</Link>
				<nav className="header-nav" aria-label={japanese ? 'メイン' : 'Main'}>
					{links.map(({ title, to }) => (
						<Link
							key={to}
							to={to}
							aria-current={currentSection === to ? 'true' : undefined}
						>
							{title}
						</Link>
					))}
				</nav>
				<div className="header-tools ml-auto flex items-center">
					<Search menus={menus[language.code]} />
					<label className="language flex items-center">
						<svg
							viewBox="0 0 18 18"
							width="18"
							height="18"
							fill="currentColor"
							shapeRendering="crispEdges"
							aria-hidden
						>
							<path
								fillRule="evenodd"
								d="M6 1h6v1h2v2h2v2h1v6h-1v2h-2v2h-2v1H6v-1H4v-2H2v-2H1V6h1V4h2V2h2zM6 3v1H4v2H3v6h1v2h2v1h6v-1h2v-2h1V6h-1V4h-2V3z"
							/>
							<path d="M2 8h14v2H2zM7 2h1v2H7v10h1v2H7v-2H6V4h1zm4 0h-1v2h1v10h-1v2h1v-2h1V4h-1z" />
						</svg>
						<select
							aria-label={japanese ? '言語' : 'Language'}
							value={language.code}
							onChange={(event) => {
								const selected = getLanguage(event.currentTarget.value);
								window.location.href = `https://${selected.domain}${location.pathname}${location.search}${location.hash}`;
							}}
						>
							{allLanguages.map(({ code, label }) => (
								<option key={code} value={code}>
									{label.toUpperCase()}
								</option>
							))}
						</select>
					</label>
					<ThemePicker />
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
	const japanese = language.code === 'ja';
	const sections = menus[language.code];
	const chapter = sections.find((section) =>
		section.links.some((link) => link.to === location.pathname),
	);
	const outline = japanese ? 'このページの内容' : 'On this page';
	const pages = sections
		.flatMap((section) => section.links)
		.filter((link) => link.to.startsWith('/'));
	const index = pages.findIndex((page) => page.to === location.pathname);
	const previous = pages[index - 1];
	const next = index >= 0 ? pages[index + 1] : null;

	return (
		<>
			<a href="#main" className="skip-link">
				{japanese ? '本文へ移動' : 'Skip to content'}
			</a>
			<Header chapter={chapter} />
			{file ? (
				<div className="docs-layout shell">
					<MainNavigation menus={sections} chapter={chapter} />
					<div className="chapter-bar">
						<span>{chapter?.title}</span>
						{toc && toc.links.length > 0 && (
							<details
								key={location.key}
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
										<Link
											key={to}
											to={`${location.search}${to}`}
											aria-current={
												location.hash === to ? 'location' : undefined
											}
										>
											{title}
										</Link>
									))}
								</nav>
							</details>
						)}
					</div>
					<main id="main" className="reader">
						{children}
						<a
							className="edit-link"
							href={`https://github.com/${owner}/${repo}/edit/${ref}/${file}`}
						>
							{japanese ? 'このページを編集' : 'Edit this page'}{' '}
							<span aria-hidden>↗</span>
						</a>
						<nav
							className="page-turns"
							aria-label={japanese ? '前後のページ' : 'Previous and next pages'}
						>
							{previous && (
								<Link to={previous.to} rel="prev">
									<span>
										<Arrow /> {japanese ? '前へ' : 'Previous'}
									</span>
									{previous.title}
								</Link>
							)}
							{next && (
								<Link to={next.to} rel="next">
									<span>
										{japanese ? '次へ' : 'Next'} <Arrow />
									</span>
									{next.title}
								</Link>
							)}
						</nav>
					</main>
				</div>
			) : (
				<main id="main">{children}</main>
			)}
			<footer className="shell site-footer flex items-center justify-between">
				<span>© {new Date().getFullYear()} Edmund Hung</span>
				<a href={`https://github.com/${owner}/${repo}`}>GitHub ↗</a>
			</footer>
		</>
	);
}
