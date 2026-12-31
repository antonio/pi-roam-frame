import { useSessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { useLayoutEffect, useState } from "react";
import { readingEntry } from "./navigation.ts";

/** Read row offsets only as far as needed, including the visit marker when a short chat fits in the pane. */
function* anchors(feed: HTMLElement, atEnd: boolean) {
	const top = feed.getBoundingClientRect().top;
	for (const row of feed.querySelectorAll<HTMLElement>('[data-row-key][data-scroll-anchor^="entry:"]')) {
		const id = Number(row.dataset.scrollAnchor?.slice(6));
		const revealed = row.hasAttribute("data-reveal-entry");
		yield { id, revealed, top: atEnd && !revealed ? Infinity : row.getBoundingClientRect().top - top };
	}
}

/** Only Roam's reading position needs DOM markers. Never inspect a transcript in a side view. */
function readingPosition(area: HTMLElement) {
	const feed = Array.from(area.querySelectorAll<HTMLElement>("[data-transcript-scroller]")).find(
		(node) => !node.closest("[data-coding-view]") && node.clientHeight,
	);
	if (!feed) return undefined;
	const span = feed.scrollHeight - feed.clientHeight;
	const fromEnd = (feed.hasAttribute("data-reversed") ? 0 : span) - feed.scrollTop;
	const atEnd = fromEnd <= 1;
	const atStart = fromEnd >= span - 1;
	const edge = atEnd ? (atStart ? "both" : "end") : atStart ? "start" : "middle";
	return readingEntry(anchors(feed, atEnd), feed.clientHeight, edge);
}

/** Follow scrolling and layout without changing focus, selection, the active pane or scroll ownership. */
export function useReadingPosition() {
	const area = useSessionTabs()?.area;
	const [position, setPosition] = useState<number>();
	useLayoutEffect(() => {
		const root = area?.current;
		if (!root) return;
		let frame = 0;
		const measure = () => {
			frame = 0;
			setPosition(readingPosition(root));
		};
		const schedule = () => {
			if (!frame) frame = requestAnimationFrame(measure);
		};
		const resize = new ResizeObserver(schedule);
		resize.observe(root);
		const rows = new MutationObserver(schedule);
		rows.observe(root, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ["data-scroll-anchor", "data-reveal-entry", "data-coding-area"],
		});
		root.addEventListener("scroll", schedule, true);
		measure();
		return () => {
			cancelAnimationFrame(frame);
			resize.disconnect();
			rows.disconnect();
			root.removeEventListener("scroll", schedule, true);
		};
	}, [area]);
	return position;
}
