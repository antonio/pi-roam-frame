/** Reconciles a workspace's remembered session order with its current children. */
export function reconcileOrder(
	previous: readonly string[],
	current: readonly string[],
	placement: "after" | "bottom",
	anchor: string | undefined,
): string[] {
	const present = new Set(current);
	const kept = previous.filter((id) => present.has(id));
	const known = new Set(previous);
	const added = current.filter((id) => !known.has(id));
	const index = anchor === undefined ? -1 : kept.indexOf(anchor);
	const insert = previous.length > 0 && placement === "after" && index >= 0 ? index + 1 : kept.length;
	return [...kept.slice(0, insert), ...added, ...kept.slice(insert)];
}
