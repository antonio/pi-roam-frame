import type { SessionTab } from "@earendil-works/pi-roam/v1/web/coding";
import { Children, type ReactNode } from "react";

/** Fit the badge in the header without shortening the count for assistive technology. */
export function attention(count: number | undefined) {
	if (count === undefined) return { badge: "?", label: "Inbox, count unavailable" };
	return { badge: count === 0 ? undefined : count > 99 ? "99+" : String(count), label: `Inbox, ${count} waiting` };
}

/** The host labels Chat in the reader's language. Identify the pane by role, never title. */
export function returnTarget<T extends Pick<SessionTab, "kind" | "shown">>(views: readonly T[]) {
	return views.find((view) => view.kind === "transcript" && !view.shown);
}

/**
 * TranscriptDock has no pane ID. In Roam 1.12 Chat supplies a summary slot and a composer slot
 * (both nullable); the subagent pane supplies only its composer. Count slots, not rendered nodes.
 */
export function isChatDock(children: ReactNode): boolean {
	return Children.count(children) === 2;
}
