export interface Menu {
	title: string;
	links: Array<{
		title: string;
		to: string;
	}>;
}

export interface Section extends Menu {
	groups: Array<Menu & { expanded?: boolean }>;
	archive?: { title: string; groups: Menu[] };
}

export function getMenus(section: Section): Menu[] {
	return [section, ...section.groups, ...(section.archive?.groups ?? [])];
}

export function getNavigation(sections: Section[], pathname: string) {
	for (const section of sections) {
		const chapter = getMenus(section).find((menu) =>
			menu.links.some((link) => link.to === pathname),
		);
		if (!chapter) continue;

		const menus = section.archive?.groups.includes(chapter)
			? section.archive.groups
			: [section, ...section.groups];
		const pages = menus.flatMap((menu) => menu.links);
		const index = pages.findIndex((page) => page.to === pathname);

		return {
			section,
			chapter,
			previous: pages[index - 1],
			next: pages[index + 1],
		};
	}
}

function apiLinks(path: string, names: string[]) {
	return names.map((title) => ({ title, to: `/api/${path}/${title}` }));
}

const schemaHelpers = [
	'coerceFormValue',
	'coerceStructure',
	'configureCoercion',
	'formatResult',
	'getConstraints',
	'isSchema',
];

const reactV1 = apiLinks('react', [
	'useForm',
	'useField',
	'useFormMetadata',
	'useInputControl',
	'FormProvider',
	'FormStateInput',
]);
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
			],
			groups: [
				{
					title: 'Building forms',
					expanded: true,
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
					expanded: true,
					links: [
						{ title: 'React Router', to: '/integration/react-router' },
						{ title: 'Next.js', to: '/integration/nextjs' },
						{ title: 'UI libraries', to: '/integration/ui-libraries' },
					],
				},
				{
					title: 'Migration',
					links: [{ title: 'Upgrading to v1', to: '/upgrading-v1' }],
				},
			],
		},
		{
			title: 'API Reference',
			links: [{ title: 'Installation', to: '/installation' }],
			groups: [
				{
					title: 'React hooks',
					expanded: true,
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
				{ title: 'Zod', links: apiLinks('zod/future', schemaHelpers) },
				{ title: 'Valibot', links: apiLinks('valibot/future', schemaHelpers) },
			],
			archive: {
				title: 'Earlier APIs',
				groups: [
					{ title: 'React (v1)', links: [...reactV1, ...propsV1] },
					{ title: 'Zod (v1)', links: zodV1 },
					{ title: 'Valibot (v1)', links: valibotV1 },
					{ title: 'Yup (v1)', links: yupV1 },
					{
						title: 'Standalone',
						links: [{ title: 'ValidityState', to: '/api/validitystate' }],
					},
				],
			},
		},
	],
	ja: [
		{
			title: 'ガイド',
			links: [
				{ title: '概要', to: '/overview' },
				{ title: 'チュートリアル', to: '/tutorial' },
			],
			groups: [
				{
					title: 'ガイド',
					expanded: true,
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
					expanded: true,
					links: [
						{ title: 'UI ライブラリ', to: '/integration/ui-libraries' },
						{ title: 'React Router', to: '/integration/react-router' },
						{ title: 'Next.js', to: '/integration/nextjs' },
					],
				},
				{
					title: '移行',
					links: [{ title: 'v1 へのアップグレード', to: '/upgrading-v1' }],
				},
			],
		},
		{
			title: 'API リファレンス',
			links: [{ title: 'インストール', to: '/installation' }],
			groups: [
				{ title: 'React', expanded: true, links: reactV1 },
				{
					title: 'Future APIs',
					links: apiLinks('react/future', [
						'useControl',
						'useFormData',
						'isDirty',
					]),
				},
				{ title: 'ユーティリティ', links: propsV1 },
				{ title: 'Zod スキーマ', links: zodV1 },
				{ title: 'Valibot スキーマ', links: valibotV1 },
				{ title: 'Yup スキーマ', links: yupV1 },
			],
		},
	],
};
