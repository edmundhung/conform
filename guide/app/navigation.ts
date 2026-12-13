export interface Menu {
	title: string;
	links: Array<{
		title: string;
		to: string;
	}>;
}

export type Group = Menu | { title: string; categories: Menu[] };

export interface Section extends Menu {
	groups: Group[];
	archive?: Group[];
}

const guideInstallation = '/installation?section=guides';

function getMenus(groups: Group[]): Menu[] {
	return groups.flatMap((group) =>
		'categories' in group
			? group.categories.map((category) => ({
					title: `${group.title} · ${category.title}`,
					links: category.links,
				}))
			: [group],
	);
}

export function getSearchMenus(section: Section): Menu[] {
	return [
		{
			title: section.title,
			links: section.links.filter((link) => link.to !== guideInstallation),
		},
		...getMenus(section.groups),
		...getMenus(section.archive ?? []),
	];
}

export function getNavigation(
	sections: Section[],
	pathname: string,
	search: string,
) {
	const path =
		pathname === '/installation' &&
		new URLSearchParams(search).get('section') === 'guides'
			? guideInstallation
			: pathname;
	for (const section of sections) {
		for (const groups of [
			[section, ...section.groups],
			section.archive ?? [],
		]) {
			const menus = getMenus(groups);
			const chapter = menus.find((menu) =>
				menu.links.some((link) => link.to === path),
			);
			if (!chapter) continue;

			const pages = menus.flatMap((menu) => menu.links);
			const index = pages.findIndex((page) => page.to === path);
			return {
				section,
				chapter,
				previous: pages[index - 1],
				next: pages[index + 1],
			};
		}
	}
}

function apiLinks(path: string, names: string[]) {
	return names.map((title) => ({ title, to: `/api/${path}/${title}` }));
}

function schemaHelpers(path: string): Menu[] {
	return [
		{
			title: 'Conversion',
			links: apiLinks(path, [
				'coerceFormValue',
				'coerceStructure',
				'configureCoercion',
			]),
		},
		{
			title: 'Validation',
			links: apiLinks(path, ['formatResult', 'getConstraints', 'isSchema']),
		},
	];
}

const hooksV1 = apiLinks('react', [
	'useForm',
	'useField',
	'useFormMetadata',
	'useInputControl',
]);
const componentsV1 = apiLinks('react', ['FormProvider', 'FormStateInput']);
const propsV1 = apiLinks('react', [
	'getFormProps',
	'getFieldsetProps',
	'getInputProps',
	'getSelectProps',
	'getTextareaProps',
	'getCollectionProps',
]);
const zodV1 = apiLinks('zod', [
	'parseWithZod',
	'coerceFormValue',
	'getZodConstraint',
	'conformZodMessage',
]);
const valibotV1 = apiLinks('valibot', [
	'parseWithValibot',
	'coerceFormValue',
	'getValibotConstraint',
	'conformValibotMessage',
]);
const yupV1 = apiLinks('yup', ['parseWithYup', 'getYupConstraint']);

export const navigation: Record<string, Section[]> = {
	en: [
		{
			title: 'Guides',
			links: [
				{ title: 'Overview', to: '/overview' },
				{ title: 'Tutorial', to: '/tutorial' },
				{ title: 'Installation', to: guideInstallation },
				{ title: 'Upgrading to v1', to: '/upgrading-v1' },
			],
			groups: [
				{
					title: 'Concept',
					links: [
						{ title: 'Validation', to: '/validation' },
						{ title: 'Nested fields and arrays', to: '/complex-structures' },
						{ title: 'Intent buttons', to: '/intent-button' },
						{ title: 'Checkboxes and radios', to: '/checkbox-and-radio-group' },
						{ title: 'File uploads', to: '/file-upload' },
						{ title: 'Accessibility', to: '/accessibility' },
					],
				},
				{
					title: 'Integrations',
					links: [
						{ title: 'React Router', to: '/integration/react-router' },
						{ title: 'Next.js', to: '/integration/nextjs' },
						{ title: 'UI libraries', to: '/integration/ui-libraries' },
					],
				},
			],
		},
		{
			title: 'API Reference',
			links: [{ title: 'Installation', to: '/installation' }],
			groups: [
				{
					title: 'React',
					categories: [
						{
							title: 'Hooks',
							links: apiLinks('react/future', [
								'useForm',
								'useField',
								'useFormMetadata',
								'useFormData',
								'useControl',
								'useIntent',
							]),
						},
						{
							title: 'Components',
							links: apiLinks('react/future', [
								'FormProvider',
								'BaseControl',
								'PreserveBoundary',
							]),
						},
						{
							title: 'Submissions',
							links: apiLinks('react/future', [
								'parseSubmission',
								'resolveSubmission',
								'report',
							]),
						},
						{
							title: 'Configuration',
							links: apiLinks('react/future', [
								'configureForms',
								'defineIntent',
								'defineCustomState',
							]),
						},
						{
							title: 'Utilities',
							links: apiLinks('react/future', [
								'getFieldValue',
								'isDirty',
								'memoize',
							]),
						},
					],
				},
				{ title: 'Zod', categories: schemaHelpers('zod/future') },
				{ title: 'Valibot', categories: schemaHelpers('valibot/future') },
			],
			archive: [
				{
					title: 'React (v1)',
					categories: [
						{ title: 'Hooks', links: hooksV1 },
						{ title: 'Components', links: componentsV1 },
						{ title: 'Props', links: propsV1 },
					],
				},
				{ title: 'Zod (v1)', links: zodV1 },
				{ title: 'Valibot (v1)', links: valibotV1 },
				{ title: 'Yup (v1)', links: yupV1 },
				{
					title: 'Standalone',
					links: [{ title: 'ValidityState', to: '/api/validitystate' }],
				},
			],
		},
	],
	ja: [
		{
			title: 'ガイド',
			links: [
				{ title: '概要', to: '/overview' },
				{ title: 'チュートリアル', to: '/tutorial' },
				{ title: 'インストール', to: guideInstallation },
				{ title: 'v1 へのアップグレード', to: '/upgrading-v1' },
			],
			groups: [
				{
					title: 'コンセプト',
					links: [
						{ title: 'バリデーション', to: '/validation' },
						{
							title: 'ネストされたオブジェクトと配列',
							to: '/complex-structures',
						},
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
			],
		},
		{
			title: 'API リファレンス',
			links: [{ title: 'インストール', to: '/installation' }],
			groups: [
				{
					title: 'React',
					categories: [
						{ title: 'フック', links: hooksV1 },
						{ title: 'コンポーネント', links: componentsV1 },
						{
							title: 'Future APIs',
							links: apiLinks('react/future', [
								'useControl',
								'useFormData',
								'isDirty',
							]),
						},
						{ title: 'ユーティリティ', links: propsV1 },
					],
				},
				{ title: 'Zod', links: zodV1 },
				{ title: 'Valibot', links: valibotV1 },
				{ title: 'Yup', links: yupV1 },
			],
		},
	],
};
