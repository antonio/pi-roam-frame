import assert from "node:assert/strict";
import { test } from "node:test";
import { deviceSettings } from "../src/left/device.ts";

// Native contract: a regular browser or another WebKit handler must not expose Device settings.
test("device settings require the frame message handler", () => {
	assert.equal(deviceSettings({}), undefined);
	assert.equal(deviceSettings({ webkit: { messageHandlers: { other: { postMessage() {} } } } }), undefined);
	assert.equal(deviceSettings({ webkit: { messageHandlers: { piFrameSettings: { postMessage: true } } } }), undefined);
});

// Native contract: no eager messages, and each tap sends only the string open with the correct receiver.
test("the device button sends a single open message per tap", () => {
	const messages: unknown[] = [];
	const bridge = {
		messages,
		postMessage(value: unknown) {
			this.messages.push(value);
		},
	};
	const open = deviceSettings({ webkit: { messageHandlers: { piFrameSettings: bridge } } });
	assert.ok(open);
	assert.deepEqual(bridge.messages, []);
	open();
	assert.deepEqual(bridge.messages, ["open"]);
});
