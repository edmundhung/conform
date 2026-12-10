import fs from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'tsdown';

const useClientModules = ['future/forms', 'future/hooks'];

function outExtensions({ format }) {
	return {
		js: format === 'esm' || format === 'es' ? '.mjs' : '.js',
	};
}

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
	format: ['esm', 'cjs'],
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
		async 'build:done'({ chunks, options }) {
			const { js } = outExtensions({ format: options.format });
			const fileNames = new Set(chunks.map((chunk) => chunk.fileName));

			for (const module of useClientModules) {
				const fileName = `${module}${js}`;

				// Fail the build rather than publish these modules without the directive.
				if (!fileNames.has(fileName)) {
					throw new Error(`Cannot add 'use client' to ${fileName}: file not emitted`);
				}

				await prependUseClient(path.join(options.outDir, fileName));
			}
		},
	},
});
