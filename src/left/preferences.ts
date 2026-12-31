import { oneOf } from "@earendil-works/pi-roam/v1";
import { frame } from "../../plugin.ts";

/** Each person's choice of workspace colors, persisted by Pi's preferences service. */
export const SidebarColors = frame.preference<"neutral" | "accent" | "workspace">("colors", {
	version: 1,
	schema: oneOf("neutral", "accent", "workspace"),
	default: "neutral",
});

/** Where new sessions enter their workspace's stable session list. */
export const SessionPlacement = frame.preference<"after" | "bottom">("session-placement", {
	version: 1,
	schema: oneOf("after", "bottom"),
	default: "after",
});

/** Text for the person's sidebar appearance control. */
export const messages = frame.messages({
	en: {
		colors: "Sidebar colors",
		neutral: "Neutral",
		accent: "One accent",
		workspace: "By workspace",
		placement: "New session position",
		after: "After current session",
		bottom: "Bottom of workspace",
	},
});
