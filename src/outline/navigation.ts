import type { Message } from "./history.ts";

/** Case-insensitive literal match; avoid lowercasing the passage, which can change its length. */
function literal(needle: string) {
	return new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "iu");
}

/** A blank query lists prompts. Otherwise show the first matching passage in each message. */
export function hits(rows: readonly Message[], query: string) {
	const needle = query.trim();
	const pattern = needle ? literal(needle) : undefined;
	return rows.flatMap((row) => {
		const at = pattern ? row.text.search(pattern) : row.prompt ? 0 : -1;
		return at < 0 ? [] : [{ ...row, at }];
	});
}

/** The prompt at or immediately before the reading position and its two neighbors. */
export function turns(rows: readonly Message[], visible: number) {
	const prompts = rows.filter((row) => row.prompt);
	const index = prompts.findLastIndex((row) => row.id <= visible);
	return { earlier: prompts[index - 1], current: prompts[index], later: prompts[index + 1] };
}

/** Result index to focus (-1 for the field), undefined if this key has no destination. */
export function destination(key: string, index: number, count: number) {
	if (key === "ArrowUp" && index >= 0) return index - 1;
	if (key === "ArrowDown" && index + 1 < count) return index + 1;
	return undefined;
}

/** Roam steers an entry link to a quarter of the viewport, clamped at the start and end. */
export function readingEntry(
	anchors: Iterable<{ id: number; top: number; revealed: boolean }>,
	height: number,
	edge: "start" | "middle" | "end" | "both",
) {
	const line = height / 4;
	const atEnd = edge === "end" || edge === "both";
	const atStart = edge === "start" || edge === "both";
	let visible: number | undefined;
	for (const { id, top, revealed } of anchors) {
		if (revealed && top >= 0 && top < height && (atStart || top >= line - 2) && (atEnd || top <= line + 2)) return id;
		if (!atEnd && visible !== undefined && top > line + 2) break;
		visible = id;
	}
	return visible;
}
