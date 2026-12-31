import assert from "node:assert/strict";
import { test } from "node:test";
import { mutationTargets } from "../.config/hk/mutation-targets.ts";

// A PR changes a component and a facet alongside tests, types, styles and tools; only executable plugin edits count.
test("mutation targets exclude tests, tooling and deletions", () => {
	const edits = [
		"src/panel/view.tsx",
		"web.tsx",
		"src/view.test.tsx",
		"src/env.d.ts",
		"test/app.test.ts",
		"src/view.css",
		".config/hk/mutate.ts",
	];
	const diff = "@@ -1,0 +2,2 @@\n+first\n+second\n@@ -7,2 +8,0 @@\n-gone\n-gone\n@@ -19 +19 @@ context\n-old\n+new";
	assert.deepEqual(
		mutationTargets(edits, () => diff),
		[
			"src/panel/view.tsx:2-2",
			"src/panel/view.tsx:3-3",
			"src/panel/view.tsx:19-19",
			"web.tsx:2-2",
			"web.tsx:3-3",
			"web.tsx:19-19",
		],
	);
});

// A large addition should sample edits across the diff instead of spending the entire budget on the first file.
test("mutation sampling spans the change within the line budget", () => {
	assert.deepEqual(
		mutationTargets(["plugin.ts", "src/view.ts"], () => "@@ -0,0 +1,12 @@", 4),
		["plugin.ts:1-1", "plugin.ts:7-7", "src/view.ts:1-1", "src/view.ts:7-7"],
	);
});
