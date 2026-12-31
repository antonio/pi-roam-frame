import { arr, bool, map, obj, type Static, str } from "@earendil-works/pi-roam/v1";
import { frame } from "../../plugin.ts";

/** One independently ordered group. Empty orders inherit (shared: host order); missing visibility choices inherit per ID. */
const order = arr(str({ min: 1 }));
const schema = obj({ order, phoneOrder: order, visible: map(bool()), phoneVisible: map(bool()) });
export type Arrangement = Static<typeof schema>;

/** Give each list its own validated personal preference with inherited defaults. */
function group(name: string) {
	return frame.preference<Arrangement>(name, {
		version: 1,
		schema,
		default: { order: [], phoneOrder: [], visible: {}, phoneVisible: {} },
	});
}

/** Independent writes keep a change to a list from replacing choices for another. */
export const sections = {
	header: group("frame-header"),
	left: group("frame-left"),
	right: group("frame-right"),
	add: group("frame-add"),
};

/** Independent preferences let either opener be restored without overwriting the other device's choice. */
export const phoneButtons = {
	left: frame.preference<boolean>("phone-left-button", { version: 1, schema: bool(), default: true }),
	right: frame.preference<boolean>("phone-right-button", { version: 1, schema: bool(), default: true }),
};
