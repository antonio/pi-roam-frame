import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	AddThing,
	MakeElsewhere,
	useLinks,
	useNarrowViewport,
	usePageSlot,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import {
	type CodingRailSection,
	type RailModel,
	type RailRow,
	RailRowView,
} from "@earendil-works/pi-roam/v1/web/coding";
import { useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useMemo, useRef, useState } from "react";
import { Orders } from "./order-slot.ts";
import { type Anchor, useWorkModel } from "./work.ts";

/** Project links select the browsing scope. Keep the host's actions, menus and drag targets intact. */
function ProjectRows({
	rows,
	model,
	selected,
	choose,
}: {
	readonly rows: readonly RailRow[];
	readonly model: RailModel;
	readonly selected: WorkspaceId | undefined;
	readonly choose: (workspace: WorkspaceId) => void;
}) {
	const projectModel = useMemo(
		(): RailModel => ({
			...model,
			state: { ...model.state, useSelected: (row) => row.workspace === selected },
			look: (row) => ({ ...model.look(row), lead: "icon" }),
		}),
		[model, selected],
	);
	return rows.map((row) => (
		<div
			key={row.workspace}
			data-project-choice={row.workspace}
			onClickCapture={(event) => {
				if (!(event.target instanceof Element) || !event.target.closest("[data-coding-row]")) return;
				event.preventDefault();
				event.stopPropagation();
				choose(row.workspace);
			}}
		>
			{row.kind === "workspace" && row.presence.kind === "inert" ? (
				<button
					className="frame-project"
					type="button"
					aria-pressed={row.workspace === selected}
					onClick={() => choose(row.workspace)}
				>
					{row.name}
				</button>
			) : (
				<RailRowView row={row} model={projectModel} />
			)}
		</div>
	));
}

/** The project selector and the native Places tree share browsing state even when moved apart. */
export function useProjects(model: RailModel, Places: CodingRailSection["component"] | undefined) {
	const { source, root, rootPath } = model;
	const narrow = useNarrowViewport();
	const [expanded, setExpanded] = useState(false);
	const [adding, setAdding] = useState(false);
	const rootFacts = source.useFacts(root);
	const scoped = rootFacts.kind === "ready" && rootFacts.value.kind === Project.name;
	const pathToList = useMemo(() => (scoped ? rootPath.slice(0, -1) : rootPath), [scoped, rootPath]);
	const list = source.useLevel(pathToList.at(-1), pathToList);
	const rows =
		list.kind === "ready"
			? model
					.level(list.value)
					.places.filter((row) => row.kind === "workspace" && (!scoped || row.workspace === root))
			: [];
	const route = useRoute();
	const path = route.kind === "target" ? route.path : undefined;
	const address = path?.join("/");
	const index = path?.indexOf(root) ?? -1;
	const arrived = index < 0 ? undefined : scoped ? root : path?.[index + 1];
	const here = rows.some((row) => row.workspace === arrived) ? arrived : undefined;
	const [picked, setPicked] = useState<WorkspaceId>();
	const last = useRef<string | undefined>(undefined);
	useEffect(() => {
		if (last.current === address) return;
		if (address === undefined || here !== undefined) last.current = address;
		if (here !== undefined) setPicked(here);
	}, [address, here]);
	const selected = rows.find((row) => row.workspace === picked) ?? rows[0];
	const id = scoped ? root : selected?.workspace;
	const name = scoped && rootFacts.kind === "ready" ? rootFacts.value.name : selected?.name;
	const selectedPath = scoped ? rootPath : selected?.path;
	const showRows = !narrow || expanded;
	const choose = (workspace: WorkspaceId) => {
		setPicked(workspace);
		setExpanded(false);
	};
	const active = source.useFacts(path?.at(-1));
	const session = active.kind === "ready" && active.value.kind === SessionWorkspace.name;
	const owner = session ? path?.at(-2) : path?.at(-1);
	const owns = id !== undefined && id === arrived;
	const empty = list.kind === "ready" && list.value.children !== undefined && rows.length === 0;
	const target = owns ? owner : (id ?? (empty ? root : undefined));
	const targetFacts = source.useFacts(target);
	const maker = useRegistry(MakeElsewhere)?.get(SessionWorkspace.name);
	const links = useLinks();
	const [ownerOrder] = usePageSlot(Orders, owner);
	const anchor = useRef<Anchor | undefined>(undefined);
	const current = session ? path?.at(-1) : undefined;
	useEffect(() => {
		if (owner === undefined || current === undefined) return;
		// Do not anchor an arriving session to itself before its parent has inserted it.
		if (ownerOrder.includes(current)) anchor.current = { workspace: owner, session: current };
		else if (anchor.current?.workspace !== owner) anchor.current = undefined;
	}, [owner, current, ownerOrder]);
	const work = useWorkModel(model, anchor);
	const projected = useMemo(() => ({ ...work, rootPath: selectedPath ?? rootPath }), [work, selectedPath, rootPath]);
	const canStart =
		maker !== undefined &&
		target !== undefined &&
		targetFacts.kind === "ready" &&
		targetFacts.value.makes.includes(SessionWorkspace.name) &&
		(!owns || active.kind === "ready");
	/** The project's own Coding start page keeps its scoped rail. Other places use Roam's native New session route. */
	const start = () => {
		if (!canStart) return;
		anchor.current = owns && current !== undefined ? { workspace: target, session: current } : undefined;
		if (scoped && targetFacts.value.kind === Project.name) links.open({ kind: "workspace", workspace: target });
		else maker.open(target);
	};
	return {
		projects: (
			<div className="frame-projects">
				<div className="frame-heading">
					<h2>Projects</h2>
					{rootFacts.kind === "ready" && rootFacts.value.makes.includes(Project.name) ? (
						<button type="button" aria-label="New project" title="New project" onClick={() => setAdding(true)}>
							+
						</button>
					) : null}
				</div>
				{narrow ? (
					<button
						className="frame-project"
						type="button"
						aria-expanded={expanded}
						data-frame-project-picker=""
						onClick={() => setExpanded(!expanded)}
					>
						{name ?? "Select a project"}
					</button>
				) : null}
				{showRows && scoped && rows.length === 0 ? (
					<button className="frame-project" type="button" aria-pressed="true" onClick={() => choose(root)}>
						{name}
					</button>
				) : null}
				{showRows ? <ProjectRows rows={rows} model={model} selected={id} choose={choose} /> : null}
				{adding ? (
					<AddThing
						workspace={root}
						start={{ kind: Project.name }}
						opens
						onAdded={() => setAdding(false)}
						onClose={() => setAdding(false)}
					/>
				) : null}
			</div>
		),
		work: (
			<div className="frame-work">
				<div className="frame-heading">
					<h2>Work</h2>
					<button type="button" aria-label="New session" title="New session" disabled={!canStart} onClick={start}>
						+
					</button>
				</div>
				{id !== undefined && Places !== undefined ? (
					<Places root={id} model={projected} />
				) : list.kind === "failed" ? (
					<p>{list.error}</p>
				) : list.kind === "unavailable" ? (
					<p>{list.why ?? "Projects unavailable."}</p>
				) : empty ? (
					<p>No projects yet. Use the command palette to find other sessions.</p>
				) : null}
			</div>
		),
	};
}
