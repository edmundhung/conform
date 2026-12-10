import { defineConfig } from 'tsdown';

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
	outExtensions({ format }) {
		return {
			js: format === 'esm' || format === 'es' ? '.mjs' : '.js',
		};
	},
});
