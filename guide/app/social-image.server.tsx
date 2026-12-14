import { renderToStaticMarkup } from 'react-dom/server';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import wasm from '@resvg/resvg-wasm/index_bg.wasm';
import geist from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?inline';
import pixel from '@fontsource-variable/geist-pixel/files/geist-pixel-latin-elsh-normal.woff2?inline';
import { Icon } from '~/icon';
import logo from '~/logo.svg?raw';
import computer from '~/computer.svg?raw';
import { imageHeight, imageWidth } from '~/social';

const ready: Promise<void> = import.meta.hot?.data.ready ?? initWasm(wasm);
if (import.meta.hot) import.meta.hot.data.ready = ready;

const logoUrl = `data:image/svg+xml;base64,${btoa(logo)}`;
const computerUrl = `data:image/svg+xml;base64,${btoa(computer)}`;
const font = {
	fontBuffers: [geist, pixel].map((url) =>
		Uint8Array.from(atob(url.split(',')[1]), (char) => char.charCodeAt(0)),
	),
};

type Card = { title: string; group: string };

function wrapTitle(title: string) {
	if (title.length <= 16) return [title];

	const middle = title.length / 2;
	let split = 0;
	for (const space of title.matchAll(/ /g)) {
		if (Math.abs(space.index - middle) < Math.abs(split - middle)) {
			split = space.index;
		}
	}
	return split ? [title.slice(0, split), title.slice(split + 1)] : [title];
}

function DocTitle({ title, group }: Card) {
	const lines = wrapTitle(title);
	const longestLine = Math.max(...lines.map((line) => line.length));
	const titleWidth = 520;
	const size = Math.min(96, titleWidth / (longestLine * 0.5));
	return (
		<g transform={`translate(72 ${280 - ((lines.length - 1) * size) / 2})`}>
			<g transform="translate(0 -28) scale(2)" color="#e7522d">
				<Icon name="folder" />
			</g>
			<text x="48" fontSize="34" letterSpacing="-1" fill="#555559">
				{group}
			</text>
			<g fontFamily="Geist Pixel" fontSize={size} letterSpacing={-size * 0.04}>
				{lines.map((line, index) => (
					<text key={index} y={30 + size * (0.75 + index)}>
						{line}
					</text>
				))}
			</g>
		</g>
	);
}

function Headline() {
	return (
		<g fontSize="76" letterSpacing="-3">
			<text x="72" y="296" stroke="#232325" strokeWidth="1.5">
				React forms,
			</text>
			<text x="72" y="380" fontFamily="Geist Pixel">
				the{' '}
				<tspan fill="#e7522d" fontSize="64" dy="-5">
					&lt;
				</tspan>
				<tspan dy="5">HTML</tspan>
				<tspan fill="#e7522d" fontSize="64" dy="-5">
					&gt;
				</tspan>
				<tspan dy="5"> way.</tspan>
			</text>
		</g>
	);
}

export async function renderImage(card?: Card) {
	await ready;
	const svg = renderToStaticMarkup(
		<svg
			xmlns="http://www.w3.org/2000/svg"
			width={imageWidth}
			height={imageHeight}
			fontFamily="Geist"
			fill="#232325"
		>
			<rect width="100%" height="100%" fill="#fbfbfb" />
			<image href={logoUrl} x="72" y="72" width="258" height="48" />
			<image href={computerUrl} x="680" y="120" width="500" height="390" />
			{card ? <DocTitle {...card} /> : <Headline />}
			<text x="72" y="554" fill="#555559" fontSize="32" letterSpacing="-1">
				conform.guide
			</text>
			<g transform="translate(278 530) scale(1.75)" color="#e7522d">
				<Icon name="external" />
			</g>
		</svg>,
	);
	const renderer = new Resvg(svg, { font });
	let image;
	try {
		image = renderer.render();
		return image.asPng();
	} finally {
		image?.free();
		renderer.free();
	}
}
