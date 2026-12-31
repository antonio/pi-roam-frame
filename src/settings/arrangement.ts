import type { Arrangement } from "./preferences.ts";

/** Phone order and each phone visibility override inherit separately. */
function orderOf(value: Arrangement, phone: boolean) {
	return phone && value.phoneOrder.length ? value.phoneOrder : value.order;
}

/** Keep basic navigation, the way back to Chat and Roam's command menu (the Search header in 1.12). */
export function canHide(part: string) {
	return part !== "frame.views" && part !== "pi.coding.search" && part !== "frame.projects" && part !== "frame.work";
}

/** Shared visibility defaults to shown, including for new plugins. */
export function shown(value: Arrangement, phone: boolean, part: string) {
	if (!canHide(part)) return true;
	return (phone ? value.phoneVisible[part] : undefined) ?? value.visible[part] ?? true;
}

/** Stable sort only items the host actually supplied. Unknown IDs follow known ones in host order. */
export function ordered<T>(
	groups: readonly Arrangement[],
	phone: boolean,
	items: readonly T[],
	id: (item: T) => string,
) {
	const known = new Set(groups.flatMap((group) => orderOf(group, phone)));
	const rank = new Map([...known].map((part, index) => [part, index]));
	const position = (item: T) => rank.get(id(item)) ?? rank.size;
	return items.toSorted((a, b) => position(a) - position(b));
}

/** Only for sidebar contributions and Add view choices, not open panes or command registrations. */
export function arrange(groups: readonly Arrangement[], phone: boolean) {
	return <T>(items: readonly T[], id: (item: T) => string) =>
		ordered(groups, phone, items, id).filter((item) => groups.every((group) => shown(group, phone, id(item))));
}

/** Undefined removes just this choice, restoring inheritance. */
export function visibility(
	value: Arrangement,
	phone: boolean,
	part: string,
	visible: boolean | undefined,
): Arrangement {
	const key = phone ? "phoneVisible" : "visible";
	const choices = { ...value[key] };
	if (visible === undefined) Reflect.deleteProperty(choices, part);
	else choices[part] = visible;
	return { ...value, [key]: choices };
}

/** Move within the IDs in the editor, including hidden rows. */
export function move(
	value: Arrangement,
	phone: boolean,
	parts: readonly string[],
	from: number,
	to: number,
): Arrangement {
	const live = [...parts];
	live.splice(to, 0, ...live.splice(from, 1));
	// Only rewrite occupied positions; a temporarily absent plugin keeps its own slot.
	const positions = new Set([...orderOf(value, phone), ...parts]);
	let next = 0;
	const order = [...positions].map((part) => (parts.includes(part) ? live[next++] : part));
	return { ...value, [phone ? "phoneOrder" : "order"]: order };
}

/** Restore shared or host order without changing visibility. */
export function resetOrder(value: Arrangement, phone: boolean): Arrangement {
	return { ...value, [phone ? "phoneOrder" : "order"]: [] };
}
