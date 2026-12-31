/** Stryker takes inclusive, one-based ranges. Sample only lines added by a zero-context diff. */
export function mutationTargets(paths: readonly string[], diff: (path: string) => string, budget = 160): string[] {
	const lines: string[] = [];
	for (const path of paths) {
		if (!/^(?:src\/[\w./-]+|plugin|server|web)\.tsx?$/.test(path) || /\.(?:test|d)\.tsx?$/.test(path)) continue;
		for (const [, first, count = "1"] of diff(path).matchAll(/^@@ -[\d,]+ \+(\d+)(?:,(\d+))? @@/gm)) {
			for (let line = Number(first); line < Number(first) + Number(count); line++) {
				lines.push(`${path}:${line}-${line}`);
			}
		}
	}
	if (lines.length <= budget) return lines;
	return Array.from({ length: budget }, (_, index) => lines[Math.floor((index * lines.length) / budget)]);
}
