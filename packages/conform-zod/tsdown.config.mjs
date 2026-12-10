import { defineConfig } from 'tsdown';

export default defineConfig({
	entry: [
		'default/index.ts',
		'v3/index.ts',
		'v3/future.ts',
		'v4/index.ts',
		'v4/future.ts',
	],
	// Builds against the zod import paths users have instead of the zod-v4 dev alias.
	tsconfig: 'tsconfig.build.json',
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
