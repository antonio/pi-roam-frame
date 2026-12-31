import assert from "node:assert/strict";
import { test } from "node:test";
import { readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { frame } from "../plugin.ts";
import { arrange, move, resetOrder, visibility } from "../src/settings/arrangement.ts";
import { catalog } from "../src/settings/catalog.ts";
import { sections } from "../src/settings/preferences.ts";

// The 1.12 rail's Archive is a separate body section, Places splits in situ and Search stays above the sortable groups.
test("discover independent slots without duplicating Archive", () => {
	const { header, left } = catalog(
		[
			{ part: "pi.coding.search", slot: "header" },
			{ part: "pi.coding.pinned-section", slot: "body" },
			{ part: "pi.coding.places", slot: "body" },
			{ part: "pi.coding.archive-section", slot: "body" },
		],
		[],
		() => "",
	);
	assert.deepEqual(header, []);
	assert.deepEqual(
		left.map((row) => row.part),
		["pi.coding.pinned-section", "frame.projects", "frame.work", "pi.coding.archive-section"],
	);
});

// Match Roam's Add view menu: omit header controls and parts that only open with an argument. Translate the title, not its ID.
test("discover only offered views", () => {
	const title = frame.messages({ en: { files: "Files" } }, "views").message("files");
	const { add } = catalog(
		[],
		[
			{ slot: "header" },
			{ part: "pi.files.file", slot: "side", opens: "open", title },
			{ part: "pi.files.files", slot: "side", opens: "menu", title },
		],
		() => "Files",
	);
	assert.deepEqual(add, [{ part: "pi.files.files", label: "Files" }]);
});

// Expectations: Contribution and preference model in docs/design.md.
const initial = sections.left.default;
const parts = ["pi.coding.pinned-section", "board.recent", "pi.coding.archive-section"];
const id = (part: string) => part;

// Phone visibility doesn't freeze shared order: Recent moves up on both, Archive disappears on phone only.
test("phone visibility inherits shared moves", () => {
	const value = move(visibility(initial, true, parts[2], false), false, parts, 1, 0);
	assert.deepEqual(arrange([value], false)(parts, id), [parts[1], parts[0], parts[2]]);
	assert.deepEqual(arrange([value], true)(parts, id), [parts[1], parts[0]]);
});

// Reset one visibility choice, not order: phone follows a later shared hide while keeping Archive first.
test("phone visibility reset restores inheritance for a single item", () => {
	const ordered = move(initial, true, parts, 2, 0);
	const hidden = visibility(visibility(ordered, true, parts[0], true), true, parts[1], false);
	const reset = visibility(hidden, true, parts[0], undefined);
	const shared = visibility(reset, false, parts[0], false);
	assert.deepEqual(arrange([shared], true)(parts, id), [parts[2]]);
	assert.deepEqual(arrange([shared], false)(parts, id), [parts[1], parts[2]]);
});

// Reset only order: phone follows new shared positions but keeps its explicit show of hidden Archive.
test("phone order reset restores inheritance without resetting visibility", () => {
	const shared = visibility(initial, false, parts[2], false);
	const phone = visibility(move(shared, true, parts, 2, 0), true, parts[2], true);
	const value = move(resetOrder(phone, true), false, parts, 0, 2);
	assert.deepEqual(arrange([value], true)(parts, id), [parts[1], parts[2], parts[0]]);
});

// Missing plugin retains its slot and hidden choice through a write and Roam read. New contributions stay in supplied order.
test("uninstalled contribution keeps position and visibility across a move", () => {
	const known = move(initial, false, parts, 0, 2);
	const hidden = visibility(known, false, parts[2], false);
	const moved = move(hidden, false, [parts[1], parts[0]], 0, 1);
	const stored = readPreferenceValue(sections.left, { version: 1, value: JSON.parse(JSON.stringify(moved)) });
	const installed = ["z", ...parts, "a"];
	assert.deepEqual(arrange([stored], false)(installed, id), [parts[0], parts[1], "z", "a"]);
	const restored = visibility(stored, false, parts[2], true);
	assert.deepEqual(arrange([restored], false)(installed, id), [parts[0], parts[2], parts[1], "z", "a"]);
});

// Left navigation must remain reachable after reading a preference that hides it.
test("main navigation stays visible", () => {
	const navigation = ["frame.projects", "frame.work"];
	const value = visibility(visibility(initial, false, navigation[0], false), false, navigation[1], false);
	assert.deepEqual(arrange([value], true)(navigation, id), navigation);
});

// The 1.12 Search header opens the command palette. A saved hide for that ID must have no effect.
test("the command palette is never hidden", () => {
	const value = visibility(initial, true, "pi.coding.search", false);
	assert.deepEqual(arrange([value], true)(["pi.coding.search"], id), ["pi.coding.search"]);
});

// Recovery: an old or malformed setting cannot hide the route to active views.
test("open views remains reachable even when marked hidden", () => {
	const value = visibility(initial, false, "frame.views", false);
	assert.deepEqual(arrange([value], false)(["frame.views"], id), ["frame.views"]);
});
