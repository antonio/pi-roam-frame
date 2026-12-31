import assert from "node:assert/strict";
import { test } from "node:test";
import { checkValue } from "@earendil-works/pi-roam/v1";
import { readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { Orders } from "../src/left/order-slot.ts";
import { SessionPlacement, SidebarColors } from "../src/left/preferences.ts";

// Upgrade compatibility: the v1 wire values must still resolve under the original IDs, with neutral/after for new users.
test("the host reads both existing sidebar preferences without migration", () => {
	assert.equal(SidebarColors.name, "antonio.sidebar.colors");
	assert.equal(SessionPlacement.name, "antonio.sidebar.session-placement");
	assert.equal(SidebarColors.default, "neutral");
	assert.equal(SessionPlacement.default, "after");
	for (const value of ["neutral", "accent", "workspace"])
		assert.equal(readPreferenceValue(SidebarColors, { version: 1, value }), value);
	for (const value of ["after", "bottom"])
		assert.equal(readPreferenceValue(SessionPlacement, { version: 1, value }), value);
});

// The device-local session list remains a v2 string array, including the empty list; reject invalid entries.
test("the original page-slot records still validate", () => {
	assert.equal(Orders.name, "antonio.sidebar.session-order");
	assert.ok(Orders.stored);
	assert.ok(Orders.stored.schema);
	assert.equal(Orders.stored.version, 2);
	assert.equal(checkValue(Orders.stored.schema, ["a", "b"]), undefined);
	assert.equal(checkValue(Orders.stored.schema, []), undefined);
	assert.notEqual(checkValue(Orders.stored.schema, ["a", false]), undefined);
});
