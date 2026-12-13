const paths = {
	arrow: 'M1 7h10V6H9V4H7V2h3v2h2v2h2v1h1v2h-1v1h-2v2h-2v2H7v-2h2v-2h2V9H1z',
	external: 'M4 2h10v10h-2V6h-2v2H8v2H6v2H4v2H2v-3h2V9h2V7h2V5h2V4H4z',
	search:
		'M4 1h5v1h2v2h1v5h-1v1h2v2h2v3h-3v-2h-2v-2H9v1H4v-1H2V9H1V4h1V2h2zM4 3v1H3v5h1v1h5V9h1V4H9V3z',
	copy: 'M1 1h10v3H9V3H3v6h1v2H1zM6 6h9v9H6zM8 8v5h5V8z',
	check: 'M1 7h3v2h2v1h1V8h2V6h2V4h2V2h2v4h-2v2h-2v2H9v2H7v2H5v-2H3v-2H1z',
	folder: 'M1 1h7v2h7v12H1zM3 3v2h5V3zM3 7v6h10V7z',
	file: 'M1 1h10v2h2v2h2v10H1zM3 3v10h10V7H9V3zM5 9h6v2H5z',
	form: [
		'M1 1h14v14H1zM2 2v2h12V2zM2 5v9h12V5zM3 7h10v3H3zM4 8v1h8V8z',
		'M3 11h6v2H3z',
	],
	schema: [
		'M7 6h2v2h4v2h2v5h-5v-5h2V9H4v1h2v5H1v-5h2V8h4zM2 11v3h3v-3zM11 11v3h3v-3z',
		'M5 1h6v5H5zM6 2v3h4V2z',
	],
	server: [
		'M1 1h14v6H1zM2 2v4h12V2zM9 3h4v2H9zM1 9h14v6H1zM2 10v4h12v-4zM9 11h4v2H9z',
		'M3 3h2v2H3zM3 11h2v2H3z',
	],
	menu: 'M0 2h16v2H0zm0 5h16v2H0zm0 5h16v2H0z',
	plus: 'M7 2h2v5h5v2H9v5H7V9H2V7h5z',
	minus: 'M2 7h12v2H2z',
	hash: 'M4 1h2v3h4V1h2v3h3v2h-3v4h3v2h-3v3h-2v-3H6v3H4v-3H1v-2h3V6H1V4h3zM6 6v4h4V6z',
};

export function Icon({ name }: { name: keyof typeof paths }) {
	const icon = paths[name];
	const [path, accent] = typeof icon === 'string' ? [icon] : icon;

	return (
		<svg
			className="icon"
			viewBox="0 0 16 16"
			width="16"
			height="16"
			fill="currentColor"
			fillRule="evenodd"
			shapeRendering="crispEdges"
			aria-hidden
		>
			<path d={path} />
			{accent && <path d={accent} fill="var(--signal)" />}
		</svg>
	);
}
