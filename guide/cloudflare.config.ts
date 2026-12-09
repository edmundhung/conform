import { execSync } from 'node:child_process';
import { bindings, defineConfig } from 'cf/config';

export default defineConfig(({ mode }) => ({
	worker: {
		name: 'conform-guide',
		entrypoint: './workers/app.ts',
		compatibilityDate: '2026-10-23',
		observability: {
			enabled: true,
		},
		previewUrls: false,
		workersDev: false,
		cache: {
			enabled: true,
		},
		domains: [
			'conform.guide',
			'ja.conform.guide',
			// Previews are served on <name>.preview.conform.guide
			{ hostname: 'preview.conform.guide', production: false, previews: true },
		],
		env: {
			BRANCH: bindings.text(getBranch(mode)),
			GITHUB_ACCESS_TOKEN: bindings.secret(),
		},
	},
}));

// The docs are fetched from GitHub at this branch
function getBranch(mode: string | undefined): string {
	// Set by Workers Builds
	const branch = process.env.WORKERS_CI_BRANCH;

	if (branch) {
		return branch;
	}

	if (mode === 'development') {
		try {
			const branch = execSync('git branch --show-current', {
				encoding: 'utf-8',
			}).trim();

			if (branch) {
				return branch;
			}
		} catch {
			// Git is unavailable or this is not a repository
		}
	}

	return 'main';
}
