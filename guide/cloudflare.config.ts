import { execSync } from 'node:child_process';
import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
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
			BRANCH: bindings.text(getBranch()),
			GITHUB_ACCESS_TOKEN: bindings.secret(),
		},
	},
});

// The docs are fetched from GitHub at this branch
function getBranch(): string {
	// Set by Workers Builds
	if (process.env.WORKERS_CI_BRANCH) {
		return process.env.WORKERS_CI_BRANCH;
	}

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

	// No branch is checked out, such as in a pull request check
	return 'main';
}
