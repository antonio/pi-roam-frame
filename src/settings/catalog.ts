import type { MessageData } from "@earendil-works/pi-roam/v1";
import type { CodingRailSection } from "@earendil-works/pi-roam/v1/web/coding";
import type { SessionPart } from "@earendil-works/pi-roam/v1/web/transcript";

/** Labels are display-only. Only part names cross the preference boundary. */
export type Row = { part: string; label: string };

type Rail = Pick<CodingRailSection, "part" | "title" | "slot">;
type Session = Pick<Extract<SessionPart, { slot: "side" }>, "part" | "title" | "slot" | "opens"> | { slot: "header" };

/** Untitled contributions outside Coding keep their stable name as a fallback label. */
const labels = new Map([
	["pi.coding.pinned-section", "Pinned"],
	["pi.coding.archive-section", "Archive"],
]);

/** Discover header and body independently, and only choices available in Add view. */
export function catalog(rail: readonly Rail[], parts: readonly Session[], text: (message: MessageData) => string) {
	const header: Row[] = [];
	const left: Row[] = [];
	for (const { part, title, slot } of rail) {
		if (part === "pi.coding.search") continue;
		if (part === "pi.coding.places") {
			left.push({ part: "frame.projects", label: "Projects" }, { part: "frame.work", label: "Work" });
			continue;
		}
		const label = title ? text(title) : (labels.get(part) ?? part);
		(slot === "header" ? header : left).push({ part, label });
	}
	const right = [
		{ part: "frame.details", label: "Session details" },
		{ part: "frame.outline", label: "Outline" },
		{ part: "frame.views", label: "Open views" },
	];
	const add = parts.flatMap((entry) =>
		entry.slot === "side" && entry.opens === "menu" ? [{ part: entry.part, label: text(entry.title) }] : [],
	);
	return { header, left, right, add };
}
