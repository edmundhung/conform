import {
	Links,
	Meta,
	Outlet,
	Scripts,
	ScrollRestoration,
	useRouteError,
	useRouteLoaderData,
	isRouteErrorResponse,
} from 'react-router';
import type { Route } from './+types/root';
import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url';
import { Guide } from '~/layout';
import favicon from '~/favicon.svg';
import { getMetadata } from '~/util';
import stylesUrl from '~/styles.css?url';

export const links: Route.LinksFunction = () => {
	return [
		{
			rel: 'preload',
			as: 'font',
			type: 'font/woff2',
			crossOrigin: 'anonymous',
			href: geist,
		},
		{ rel: 'stylesheet', href: stylesUrl },
		{ rel: 'icon', type: 'image/svg+xml', href: favicon },
	];
};

export function loader({ context, request }: Route.LoaderArgs) {
	return { ...getMetadata(context), origin: new URL(request.url).origin };
}

export const meta: Route.MetaFunction = () => [{ title: 'Conform Guide' }];

export function ErrorBoundary() {
	const error = useRouteError();

	return (
		<Document>
			<div className="flex flex-col h-screen items-center justify-center p-4">
				<h1 className="text-3xl font-medium tracking-wider">
					{isRouteErrorResponse(error)
						? `${error.status} ${error.statusText}`
						: (error?.toString() ?? 'Unknown error')}
				</h1>
			</div>
		</Document>
	);
}

export default function App() {
	return (
		<Document>
			<Guide>
				<Outlet />
			</Guide>
		</Document>
	);
}

function Document({ children }: { children: React.ReactNode }) {
	// Missing if the root loader failed and the error boundary renders instead
	const data = useRouteLoaderData<typeof loader>('root');

	return (
		<html lang={data?.language.code ?? 'en'}>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width, initial-scale=1" />
				<Meta />
				<Links />
			</head>
			<body className="antialiased">
				{children}
				<ScrollRestoration />
				<Scripts />
			</body>
		</html>
	);
}
