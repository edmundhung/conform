import { data } from 'react-router';
import type { Route } from './+types/$';
import { parse } from '~/markdoc';
import { Markdown } from '~/components';
import { socialMeta } from '~/social';
import { getDocPath, formatTitle, getFileContent } from '~/util';

export const headers: Route.HeadersFunction = ({ loaderHeaders }) => {
	return loaderHeaders;
};

export const meta: Route.MetaFunction = ({ matches, loaderData, location }) => {
	const title = formatTitle(loaderData?.toc.title);
	if (!loaderData) return [{ title }];

	return socialMeta({
		origin: matches[0].loaderData?.origin,
		pathname: location.pathname,
		title,
		description: loaderData.description,
	});
};

export async function loader({ params, context }: Route.LoaderArgs) {
	const file = `${getDocPath(context)}/${params['*']}.md`;
	const readme = await getFileContent(context, file);
	const { content, toc, description } = parse(readme);

	return data(
		{
			file,
			content,
			toc,
			description,
		},
		{
			headers: {
				'Cache-Control': 'public, max-age=60',
				// Keep the page in the Worker cache for an hour
				'Cloudflare-CDN-Cache-Control': 'max-age=3600',
			},
		},
	);
}

export default function Page({ loaderData }: Route.ComponentProps) {
	const { content } = loaderData;

	return <Markdown content={content} />;
}
