import { getParentPaths } from '@conform-to/dom';

const errorKeysCache = new WeakMap<
	Record<string, unknown>,
	Map<string, string[]>
>();

/**
 * Returns the keys of `fieldErrors` at the given name or any child path.
 * The keys are indexed by each of their parents once per `fieldErrors` object.
 */
export function getErrorKeys(
	fieldErrors: Record<string, unknown>,
	name = '',
): string[] {
	let errorKeys = errorKeysCache.get(fieldErrors);

	if (!errorKeys) {
		errorKeys = new Map();

		for (const key of Object.keys(fieldErrors)) {
			for (const parent of [key, ...getParentPaths(key)]) {
				const keys = errorKeys.get(parent);

				if (keys) {
					keys.push(key);
				} else {
					errorKeys.set(parent, [key]);
				}
			}
		}

		errorKeysCache.set(fieldErrors, errorKeys);
	}

	return errorKeys.get(name) ?? [];
}
