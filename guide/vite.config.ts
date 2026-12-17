import { fileURLToPath } from 'node:url';
import { cloudflare } from '@cloudflare/vite-plugin';
import { reactRouter } from '@react-router/dev/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [cloudflare(), reactRouter()],
	resolve: {
		tsconfigPaths: true,
		alias: [
			{
				find: /^@conform-to\/(react|dom)(\/future)?$/,
				replacement: fileURLToPath(
					new URL('../packages/conform-$1$2/index.ts', import.meta.url),
				),
			},
			{
				find: '@conform-to/zod/v4/future',
				replacement: fileURLToPath(
					new URL('../packages/conform-zod/v4/future.ts', import.meta.url),
				),
			},
		],
		dedupe: ['react', 'react-dom', 'zod'],
	},
	server: {
		port: 3000,
	},
});
