import assert from "node:assert/strict";
import { test } from "node:test";
import type { SessionTab } from "@earendil-works/pi-roam/v1/web/coding";
import { attention, isChatDock, returnTarget } from "../src/right/model.ts";

// docs/design.md, Top: an unreadable Inbox has an explicit unknown badge, an empty one has none.
test("Inbox distinguishes missing data from zero", () => {
	assert.equal(attention(undefined).badge, "?");
	assert.equal(attention(0).badge, undefined);
});

// docs/design.md, Top: show the actionable count; keep even large totals in the accessible name.
test("Inbox keeps its compact badge and announces the whole count", () => {
	assert.deepEqual(attention(2), { badge: "2", label: "Inbox, 2 waiting" });
	assert.deepEqual(attention(100), { badge: "99+", label: "Inbox, 100 waiting" });
});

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
