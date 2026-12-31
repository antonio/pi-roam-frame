// A restrained palette keeps tree lines visible on both Pi themes.
const HUES = [125, 140, 155, 170, 185, 200, 215, 230, 245, 260, 275, 290, 305, 320, 335, 350];
const PLACE = '[data-coding-item-of="place"]';

/** Colors sibling lists deterministically, separating adjacent workspaces and their parent by at least 45 hue degrees. */
export function colorWorkspaces(rail: Element): void {
	const groups = new Map<Element, HTMLElement[]>();
	for (const place of rail.querySelectorAll<HTMLElement>(PLACE)) {
		const parent = place.parentElement;
		if (parent === null || place.dataset.codingItem === undefined) continue;
		const siblings = groups.get(parent) ?? [];
		siblings.push(place);
		groups.set(parent, siblings);
	}
	for (const [container, siblings] of groups) {
		const parent = container.closest<HTMLElement>(PLACE);
		const hue = Number.parseFloat(parent?.style.getPropertyValue("--sidebar-hue") ?? "");
		const hues = workspaceHues(
			siblings.map((place) => place.dataset.codingItem ?? ""),
			Number.isNaN(hue) ? undefined : hue,
		);
		for (const [index, place] of siblings.entries()) place.style.setProperty("--sidebar-hue", String(hues[index]));
	}
}

/** Use stable ID precedence to break color ties; assign each hue in display order for rendering. */
export function workspaceHues(ids: readonly string[], parent: number | undefined): number[] {
	const chosen: number[] = [];
	const ordered = ids.map((id, index) => ({ id, index })).sort((a, b) => a.id.localeCompare(b.id));
	for (const { id, index } of ordered) {
		let hash = 2166136261;
		for (const char of id) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
		const neighbors = [parent, chosen[index - 1], chosen[index + 1]];
		const start = (hash >>> 0) % HUES.length;
		const choices = [...HUES.slice(start), ...HUES.slice(0, start)];
		chosen[index] =
			choices.find((candidate) =>
				neighbors.every((other) => other === undefined || Math.abs(candidate - other) >= 45),
			) ?? 220;
	}
	return chosen;
}

/** Whether a changed subtree contains a workspace whose sibling colors may need recalculating. */
export function hasWorkspace(node: Node): boolean {
	return node instanceof Element && (node.matches(PLACE) || node.querySelector(PLACE) !== null);
}
