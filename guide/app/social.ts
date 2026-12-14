export const imageWidth = 1200;
export const imageHeight = 630;

export function socialMeta({
	origin,
	pathname = '/',
	title,
	description,
}: {
	origin: string | undefined;
	pathname?: string;
	title: string;
	description?: string;
}) {
	if (!origin) return [{ title }];

	const path = pathname.replace(/\/$/, '') || '/';
	const image = `${origin}/og${path === '/' ? '/index' : path}.png`;
	const alt = `${title} — a pixel art computer displaying a form.`;

	return [
		{ title },
		{ property: 'og:site_name', content: 'Conform' },
		{ property: 'og:type', content: 'website' },
		{ property: 'og:url', content: origin + path },
		{ property: 'og:title', content: title },
		...(description
			? [
					{ name: 'description', content: description },
					{ property: 'og:description', content: description },
				]
			: []),
		{ property: 'og:image', content: image },
		{ property: 'og:image:type', content: 'image/png' },
		{ property: 'og:image:width', content: String(imageWidth) },
		{ property: 'og:image:height', content: String(imageHeight) },
		{ property: 'og:image:alt', content: alt },
		{ name: 'twitter:card', content: 'summary_large_image' },
		{ name: 'twitter:image', content: image },
		{ name: 'twitter:image:alt', content: alt },
	];
}
