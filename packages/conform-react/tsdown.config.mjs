import fs from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'tsdown';

const formats = ['esm', 'cjs'];
const useClientEntryBases = ['future/forms', 'future/hooks'];

function outExtensions({ format }) {
	return {
		js: format === 'esm' || format === 'es' ? '.mjs' : '.js',
	};
}

const useClientEntries = new Set(
	formats.flatMap((format) => {
		const { js = '.js' } = outExtensions({ format });

		return useClientEntryBases.map((entry) => `${entry}${js}`);
	}),
);

async function prependUseClient(filePath) {
	const content = await fs.readFile(filePath, 'utf8');

	if (content.startsWith("'use client';")) {
		return;
	}

	await fs.writeFile(filePath, `'use client';\n${content}`);
}

export default defineConfig({
	entry: ['index.ts', 'future/index.ts'],
	unbundle: true,
	format: formats,
	platform: 'neutral',
	// Same syntax level as the previous Babel build.
	target: 'es2017',
	report: false,
	outputOptions: {
		// Keep the CommonJS `__esModule` marker and 'use strict' from the Rollup build.
		esModule: true,
		strict: true,
	},
	dts: {
		// Enabled by `declarationMap` in tsconfig otherwise, which also emits JS source maps.
		// Neither is published.
		sourcemap: false,
	},
	deps: {
		skipNodeModulesBundle: true,
	},
	copy: [
		{ from: '../../LICENSE', to: '.' },
		{ from: '../../README.md', to: '.' },
	],
	outExtensions,
	hooks: {
		async 'build:done'({ chunks }) {
			for (const chunk of chunks) {
				if (!useClientEntries.has(chunk.fileName)) {
					continue;
				}

				await prependUseClient(path.join('dist', chunk.fileName));
			}
		},
	},
});
