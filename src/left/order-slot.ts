import { arr, str } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";
import { frame } from "../../plugin.ts";

/** One browser-local order per person and workspace. Keep the existing v2 slot for upgrades and rollback. */
export const Orders = plugin(frame.name).pageSlot<string[]>("session-order", {
	initial: [],
	stored: { version: 2, schema: arr(str()) },
});
