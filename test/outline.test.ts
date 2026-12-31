import assert from "node:assert/strict";
import { test } from "node:test";
import { INPUT_ENTRY } from "@earendil-works/pi-roam/v1/harness";
import { ChatEntry } from "@earendil-works/pi-roam/v1/sessions";
import { conversation, prepend } from "../src/outline/history.ts";
import { destination, hits, readingEntry, turns } from "../src/outline/navigation.ts";

/** A plain prompt in the older, unwrapped user format. */
function prompt(id: number, content: string) {
	return { id, kind: "pi.user", model: [{ role: "user", content }] };
}

// Only the words people and Pi said survive extraction, including chat and image-only prompts.
test("keeps visible text, not agent prompts, chat digests, mentions, thinking or tools", () => {
	const input = {
		kind: INPUT_ENTRY,
		data: { author: { kind: "person" }, chat: { messages: 1 }, mentions: [{ blocks: 1 }] },
		model: [
			{
				role: "user",
				content: ["sender", "digest", "Which seeds?", "expansion"].map((text) => ({ type: "text", text })),
			},
		],
	};
	const view = conversation({
		entries: [
			{ id: 1, kind: ChatEntry.kind, data: { said: "It's spring!" } },
			{ id: 2, ...input },
			{ id: 3, ...input, data: { author: { kind: "agent" } } },
			{ id: 4, kind: "pi.tool-result", model: [{ role: "toolResult", content: "results" }] },
			{
				id: 5,
				kind: "pi.assistant",
				model: [
					{
						role: "assistant",
						content: [
							{ type: "thinking", text: "thought" },
							{ type: "text", text: "Peas." },
							{ type: "toolCall", text: "call" },
						],
					},
				],
			},
			{ id: 7, kind: "pi.user", model: [{ role: "user", content: [{ type: "image" }] }] },
		],
	});
	assert.deepEqual(view?.rows, [
		{ id: 1, prompt: true, text: "It's spring!" },
		{ id: 2, prompt: true, text: "Which seeds?" },
		{ id: 5, prompt: false, text: "Peas." },
		{ id: 7, prompt: true, text: "Attachment" },
	]);
});

// Roam's newest-last pages have inclusive bounds and gaps in IDs. Use even a tool-only page's first ID to advance.
test("walks earlier pages and retains them through overlapping view updates", () => {
	const first = conversation({ entries: [prompt(13, "B")], before: 9 });
	assert.ok(first);
	assert.equal(first.before, 9);
	const older = prepend(first, {
		items: [
			{ id: 7, kind: "pi.tool-result" },
			{ id: 9, kind: "pi.system" },
		],
		more: true,
	});
	assert.equal(older.before, 6);
	const full = prepend(older, { items: [prompt(2, "A")], more: false });
	assert.equal(full.before, undefined);
	const next = conversation({ entries: [prompt(13, "B"), prompt(14, "C")], before: 9 }, full);
	assert.deepEqual(
		next?.rows.map((row) => row.text),
		["A", "B", "C"],
	);
	assert.equal(next?.before, undefined);
});

// A reconnect after a gap must not claim to have all history or leave inaccessible rows on screen.
test("restarts a disconnected window and drops missing conversation data", () => {
	const first = conversation({ entries: [prompt(1, "Old")] });
	const next = conversation({ entries: [prompt(15, "New")], before: 12 }, first);
	assert.equal(next?.before, 12);
	assert.deepEqual(
		next?.rows.map((row) => row.text),
		["New"],
	);
	assert.equal(conversation(null, next), undefined);
});

/** Search and movement share the same transcript; reply IDs are not prompt numbers. */
function sample() {
	const view = conversation({
		entries: [
			prompt(2, "How much?"),
			{ id: 4, kind: "pi.assistant", model: [{ role: "assistant", content: "İ: $5.00? Yes. $5.00?" }] },
			prompt(7, "$5.00?"),
			prompt(9, "$5x00?"),
		],
	});
	assert.ok(view);
	return view.rows;
}

// Blank search lists all and only prompts. One hit per message, with literal punctuation and original offsets.
test("search finds the first literal passage in prompts and replies", () => {
	assert.deepEqual(
		hits(sample(), "  ").map((hit) => hit.id),
		[2, 7, 9],
	);
	assert.deepEqual(
		hits(sample(), " $5.00? ").map((hit) => [hit.id, hit.at]),
		[
			[4, 3],
			[7, 0],
		],
	);
	assert.equal(hits(sample(), "YES")[0]?.id, 4);
	assert.deepEqual(hits(sample(), "absent"), []);
});

// Earlier and later refer to the prompts around the current turn, including when reading its answer.
test("turn selection follows the visible entry without wrapping", () => {
	const rows = sample();
	assert.deepEqual(turns(rows, 7), { earlier: rows[0], current: rows[2], later: rows[3] });
	assert.deepEqual(turns(rows, 4), { earlier: undefined, current: rows[0], later: rows[2] });
	assert.deepEqual(turns(rows, 9), { earlier: rows[2], current: rows[3], later: undefined });
	assert.deepEqual(turns(rows, 1), { earlier: undefined, current: undefined, later: rows[0] });
});

// Arrow keys step from the search field through the list and back; Tab stays native.
test("keyboard focus stays within the result bounds and can return to search", () => {
	assert.equal(destination("ArrowDown", -1, 2), 0);
	assert.equal(destination("ArrowDown", 0, 2), 1);
	assert.equal(destination("ArrowDown", 1, 2), undefined);
	assert.equal(destination("ArrowUp", 1, 2), 0);
	assert.equal(destination("ArrowUp", 0, 2), -1);
	assert.equal(destination("ArrowDown", -1, 0), undefined);
	assert.equal(destination("Tab", 0, 2), undefined);
});

// Roam positions deep links a quarter-screen down. An explicit visit still wins at a clamped edge.
test("tracks a revealed prompt until the reader moves on", () => {
	const anchors = [
		{ id: 2, top: 20, revealed: true },
		{ id: 4, top: 60, revealed: false },
		{ id: 7, top: 101, revealed: false },
		{ id: 9, top: 200, revealed: false },
	];
	assert.equal(readingEntry(anchors, 400, "start"), 2);
	assert.equal(readingEntry(anchors, 400, "middle"), 7);
	assert.equal(readingEntry(anchors, 400, "end"), 9);
	assert.equal(readingEntry([{ id: 7, top: 190, revealed: true }, anchors[3]], 400, "end"), 7);
	assert.equal(readingEntry(anchors, 400, "both"), 2);
	assert.equal(readingEntry([], 400, "middle"), undefined);
});
