import { useEffect, useState } from 'react';
import { useRootLoaderData } from '~/components';

const system = {
	value: 'system',
	en: 'System default',
	ja: 'システム設定',
	icon: 'M0 2h18v11h-7v2h3v2H4v-2h3v-2H0zM2 4v7h14V4z',
};

const themes = [
	{
		value: 'light',
		en: 'Light',
		ja: 'ライト',
		icon: 'M8 0h2v3H8zM8 15h2v3H8zM0 8h3v2H0zM15 8h3v2h-3zM2 2h2v2H2zM14 2h2v2h-2zM2 14h2v2H2zM14 14h2v2h-2zM6 4h6v2h2v6h-2v2H6v-2H4V6h2zM6 6v6h6V6z',
	},
	{
		value: 'dark',
		en: 'Dark',
		ja: 'ダーク',
		icon: 'M6 1h4v2H8v5h2v2h5V8h2v4h-1v2h-2v2h-2v1H6v-1H4v-2H2v-2H1V6h1V4h2V2h2zM6 4H5v1H4v2H3v4h1v2h1v1h2v1h4v-1h2v-1h1v-1H9v-1H7V9H6z',
	},
	system,
];

export function ThemeScript() {
	return (
		<script>{`try {
			const theme = localStorage.getItem('theme');
			if (theme === 'light' || theme === 'dark') document.documentElement.style.colorScheme = theme;
		} catch {}`}</script>
	);
}

function ThemeIcon({ path }: { path: string }) {
	return (
		<svg
			viewBox="0 0 18 18"
			width="18"
			height="18"
			fill="currentColor"
			fillRule="evenodd"
			shapeRendering="crispEdges"
			aria-hidden
		>
			<path d={path} />
		</svg>
	);
}

export function ThemePicker() {
	const { language } = useRootLoaderData();
	const locale = language.code === 'ja' ? 'ja' : 'en';
	const label = locale === 'ja' ? 'テーマ' : 'Theme';
	const [current, setCurrent] = useState(system);
	const title = `${label}: ${current[locale]}`;

	useEffect(() => {
		const { colorScheme } = document.documentElement.style;
		setCurrent(themes.find((theme) => theme.value === colorScheme) ?? system);
	}, []);

	function choose(theme: (typeof themes)[number]) {
		setCurrent(theme);
		document.documentElement.style.colorScheme =
			theme === system ? '' : theme.value;
		try {
			localStorage.setItem('theme', theme.value);
		} catch {}
	}

	return (
		<>
			<button
				type="button"
				className="theme-trigger"
				popoverTarget="theme-options"
				aria-label={title}
				title={title}
			>
				<ThemeIcon path={current.icon} />
			</button>
			<div id="theme-options" popover="auto" role="group" aria-label={label}>
				{themes.map((option) => (
					<button
						key={option.value}
						type="button"
						popoverTarget="theme-options"
						popoverTargetAction="hide"
						aria-pressed={current === option}
						onClick={() => choose(option)}
					>
						<ThemeIcon path={option.icon} />
						{option[locale]}
					</button>
				))}
			</div>
		</>
	);
}
