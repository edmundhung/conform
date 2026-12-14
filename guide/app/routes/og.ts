import type { Route } from './+types/og';
import { parse } from '~/markdoc';
import { getNavigation, navigation } from '~/navigation';
import { getFileContent, getMetadata, notFound } from '~/util';

export async function loader({ params, context }: Route.LoaderArgs) {
	const match = /^([\w-]+(?:\/[\w-]+)*)\.png$/.exec(params['*']);
	if (!match) throw notFound();

	const path = match[1];
	let card;
	if (path !== 'index') {
		const { language } = getMetadata(context);
		const file = `${language.docPath}/${path}.md`;
		const { toc } = parse(await getFileContent(context, file));
		const page = getNavigation(navigation.en, `/${path}`, 'api');
		const title =
			language.code === 'ja'
				? (page?.current.title ?? path.split('/').at(-1))
				: toc.title;
		if (title) {
			card = {
				title,
				group:
					page?.chapter.title ??
					(path.startsWith('api/') ? 'API Reference' : 'Guides'),
			};
		}
	}

	const { renderImage } = await import('~/social-image.server');
	const png = await renderImage(card);
	return new Response(png.slice(), {
		headers: {
			'Content-Type': 'image/png',
			'Cache-Control': 'public, max-age=3600',
			'Cloudflare-CDN-Cache-Control': 'max-age=604800',
		},
	});
}
