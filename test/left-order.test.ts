import assert from "node:assert/strict";
import { test } from "node:test";
import { reconcileOrder } from "../src/left/order.ts";

// Stable local order (design: Left): establish the host baseline even when an active row is known, then ignore activity.
test("activity does not reshuffle sessions", () => {
	const baseline = reconcileOrder([], ["b", "a", "c"], "after", "a");
	assert.deepEqual(baseline, ["b", "a", "c"]);
	assert.deepEqual(reconcileOrder(baseline, ["c", "a", "b"], "after", "a"), baseline);
});

// After current: insert new siblings as one block in host order, drop archived siblings, and make replay a no-op.
test("new sessions follow the active sibling once", () => {
	const current = ["x", "a", "y", "b"];
	const next = reconcileOrder(["a", "gone", "b"], current, "after", "a");
	assert.deepEqual(next, ["a", "x", "y", "b"]);
	assert.deepEqual(reconcileOrder(next, current, "after", "a"), next);
});

// Bottom mode and missing anchors both append instead of moving the surviving rows.
test("bottom and absent or departed anchors append", () => {
	const previous = ["a", "b", "c"];
	const current = ["c", "x", "a"];
	assert.deepEqual(reconcileOrder(previous, current, "bottom", "a"), ["a", "c", "x"]);
	assert.deepEqual(reconcileOrder(previous, current, "after", "b"), ["a", "c", "x"]);
	assert.deepEqual(reconcileOrder(previous, current, "after", undefined), ["a", "c", "x"]);
});
