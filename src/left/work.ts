import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { slotOf, useHeld, useHost, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import type { HeldLevel, LevelAnswer, RailModel } from "@earendil-works/pi-roam/v1/web/coding";
import { type RefObject, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { reconcileOrder } from "./order.ts";
import { Orders } from "./order-slot.ts";
import { SessionPlacement } from "./preferences.ts";

/** One new-session anchor, kept across the trip to the start composer. */
export type Anchor = { readonly workspace: WorkspaceId; readonly session: WorkspaceId };

type Placement = typeof SessionPlacement.default;
type OrderMap = ReadonlyMap<WorkspaceId, readonly string[]>;

/** Shared by each of Roam's three readers of an open workspace. */
type OrderTracking = {
	readonly level: RailModel["level"];
	readonly placement: Placement | undefined;
	readonly anchor: RefObject<Anchor | undefined>;
	readonly publish: (change: (orders: OrderMap) => OrderMap) => void;
};

/** Track the *full* list before Roam filters pinned rows. Never overwrite a late local or personal setting. */
function useOrderedLevel<W extends WorkspaceId | undefined>(
	useNativeLevel: (workspace: W, path: readonly WorkspaceId[]) => LevelAnswer<HeldLevel>,
	{ level, placement, anchor, publish }: OrderTracking,
	location: W,
	path: readonly WorkspaceId[],
): LevelAnswer<HeldLevel> {
	const answer = useNativeLevel(location, path);
	const held = answer.kind === "ready" ? answer.value : undefined;
	const workspace = held?.path.at(-1);
	const [order, setOrder] = usePageSlot(Orders, workspace);
	const { subscribe, ready } = slotOf(useHost(), Orders, workspace);
	const loaded = useSyncExternalStore(subscribe, ready);
	useEffect(() => {
		if (!loaded || workspace === undefined) return;
		publish((before) => (before.get(workspace) === order ? before : new Map(before).set(workspace, order)));
	}, [loaded, workspace, order, publish]);
	useEffect(() => {
		if (!loaded || placement === undefined || workspace === undefined || held?.children === undefined) return;
		const current = level(held).sessions.map((row) => row.workspace);
		const after = anchor.current?.workspace === workspace ? anchor.current.session : undefined;
		const next = reconcileOrder(order, current, placement, after);
		if (next.length !== order.length || next.some((id, i) => id !== order[i])) setOrder(next);
	}, [loaded, placement, workspace, held, level, anchor, order, setOrder]);
	return answer;
}

/** Keep the native Places tree and row actions but present sessions as leaves in stable device order. */
export function useWorkModel(model: RailModel, anchor: RefObject<Anchor | undefined>): RailModel {
	const [orders, publish] = useState<OrderMap>(new Map());
	const preference = useHeld(MyPreferences, { key: SessionPlacement.name }, ["current"]);
	const current = preference.kind === "ready" ? preference.held.data.current : undefined;
	const placement =
		current?.version === SessionPlacement.version ? readPreferenceValue(SessionPlacement, current) : undefined;
	return useMemo(() => {
		const { source, level } = model;
		const tracking = { level, placement, anchor, publish };
		return {
			...model,
			thingsShown: "none",
			source: {
				...source,
				useLevel: (useOrderedLevel<WorkspaceId | undefined>).bind(null, source.useLevel, tracking),
				useRowLevel: (useOrderedLevel<WorkspaceId>).bind(null, source.useRowLevel, tracking),
				usePathLevel: (useOrderedLevel<WorkspaceId>).bind(null, source.usePathLevel, tracking),
			},
			level: (held) => {
				const result = level(held);
				const order = orders.get(result.workspace);
				if (order === undefined) return result;
				const positions = new Map(order.map((id, i) => [id, i]));
				return {
					...result,
					sessions: [...result.sessions].sort(
						(a, b) => (positions.get(a.workspace) ?? order.length) - (positions.get(b.workspace) ?? order.length),
					),
				};
			},
			folds: (row) =>
				row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name ? false : model.folds(row),
			look: (row) => {
				const look = model.look(row);
				return row.kind === "workspace" && row.workspaceKind === SessionWorkspace.name && look.lead === "disclosure"
					? { ...look, lead: "none" }
					: look;
			},
		} satisfies RailModel;
	}, [model, placement, anchor, orders]);
}
