import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionTab } from "@earendil-works/pi-roam/v1/web/coding";
import { isChatDock, returnTarget } from "../src/right/model.ts";

// docs/design.md, Right: Back targets the existing transcript, not the first or the focused view.
test("Back to Chat targets only a non-focused transcript", () => {
	const chat: Pick<SessionTab, "kind" | "shown"> = { kind: "transcript", shown: false };
	const view: Pick<SessionTab, "kind" | "shown"> = { kind: "thing", shown: true };
	assert.equal(returnTarget([view, chat]), chat);
	assert.equal(returnTarget([view]), undefined);
	assert.equal(returnTarget([{ ...chat, shown: true }]), undefined);
});

// Roam 1.12 characterization: only the Chat dock has a summary slot before the composer, even when both are empty.
test("a subagent composer never adds a second session control", () => {
	assert.equal(isChatDock([null, null]), true);
	assert.equal(isChatDock([null, "composer"]), true);
	assert.equal(isChatDock("composer"), false);
});
