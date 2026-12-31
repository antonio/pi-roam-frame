import assert from "node:assert/strict";
import { test } from "node:test";
import { workspaceHues } from "../src/left/workspace-colors.ts";

// By workspace: siblings and parent should have visibly separate hues even when more rows than colors are present.
test("neighboring branches stay at least 45 degrees apart", () => {
	const ids = Array.from({ length: 64 }, (_, i) => `branch-${i}`);
	const hues = workspaceHues(ids, 200);
	assert.equal(hues.length, ids.length);
	hues.forEach((hue, i) => {
		assert.ok(Math.abs(hue - 200) >= 45);
		const sibling = hues[i - 1];
		if (sibling !== undefined) assert.ok(Math.abs(hue - sibling) >= 45);
	});
});

// By workspace: the same two visible siblings keep their respective hues when their display order reverses.
test("colors follow workspace IDs, not positions", () => {
	const first = workspaceHues(["green", "blue"], undefined);
	assert.deepEqual(workspaceHues(["blue", "green"], undefined), first.toReversed());
});
