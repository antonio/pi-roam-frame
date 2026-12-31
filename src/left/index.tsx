import { collect, type FacetSelf, Translations } from "@earendil-works/pi-roam/v1";
import { Components, componentOf, SearchIcon, useMessageText } from "@earendil-works/pi-roam/v1/web";
import { messages as chromeMessages } from "@earendil-works/pi-roam/v1/web/chrome";
import { RailFootView, type RailModel, RailView } from "@earendil-works/pi-roam/v1/web/coding";
import { preferenceView } from "@earendil-works/pi-roam/v1/web/preferences";
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { SessionPlacementPicker, SidebarColorPicker, useSidebarColors } from "./colors.tsx";
import { SidebarFoot } from "./foot.tsx";
import { messages, SessionPlacement, SidebarColors } from "./preferences.ts";
import { useProjects } from "./projects.tsx";
import { useArrangement } from "../settings/index.tsx";
import "./left.css";

/** Roam's Search owns focus capture, drawer close, current scope and shortcut. Give its button a visible and spoken name. */
function Palette({ children }: { readonly children: ReactNode }) {
	const label = useId();
	const container = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const host = container.current;
		if (!host) return;
		// The component token may resolve after the rail has mounted.
		const name = () => host.querySelector("[data-command-menu-button]")?.setAttribute("aria-labelledby", label);
		name();
		const observer = new MutationObserver(name);
		observer.observe(host, { childList: true, subtree: true });
		return () => observer.disconnect();
	}, [label]);
	return (
		<div className="frame-palette" ref={container}>
			{children}
			<span id={label}>
				<SearchIcon aria-hidden="true" />
				Command palette
			</span>
		</div>
	);
}

/** Keep the host's Pin commands mounted. A folded list only needs a trigger when it has rows. */
function FoldedPins({ children }: { readonly children: ReactNode }) {
	const [expanded, setExpanded] = useState(false);
	return (
		<div className="frame-folded-pins">
			<button
				type="button"
				data-frame-reveal-pins=""
				aria-expanded={expanded}
				onClick={() => setExpanded(!expanded)}
			>
				{expanded ? "Hide pinned" : "Show pinned"}
			</button>
			<div hidden={!expanded}>{children}</div>
		</div>
	);
}

/** Header actions and body groups keep their registry order, section IDs, and host model outside the Places projection. */
function ProjectRail({ model }: { readonly model: RailModel }) {
	const text = useMessageText();
	const rail = useRef<HTMLElement>(null);
	const mode = useSidebarColors(rail);
	const { root, sections } = model;
	const arrange = useArrangement("left");
	const Search = sections.find(
		(section) => section.slot === "header" && section.part === "pi.coding.search",
	)?.component;
	const header = sections.filter((section) => section.slot === "header" && section.part !== "pi.coding.search");
	const groups = sections.filter((section) => section.slot === "body");
	const { projects, work } = useProjects(
		model,
		groups.find((section) => section.part === "pi.coding.places")?.component,
	);
	const body = groups.flatMap(({ part, title, component: Section }) =>
		part === "pi.coding.places"
			? [
					{ part: "frame.projects", content: projects },
					{ part: "frame.work", content: work },
				]
			: [
					{
						part,
						content: (
							<>
								{title === undefined ? null : <h2>{text(title)}</h2>}
								<Section root={root} model={model} />
							</>
						),
					},
				],
	);
	const visible = arrange(body, (item) => item.part);
	const pinned = body.find((group) => group.part === "pi.coding.pinned-section");
	return (
		<nav className="frame-rail" ref={rail} data-sidebar-colors={mode} data-coding-rail={root} aria-label="Navigation">
			<div data-coding-rail-actions="">
				{Search === undefined ? null : (
					<Palette>
						<Search root={root} model={model} />
					</Palette>
				)}
				{arrange(header, (item) => item.part).map(({ part, component: Section }) => (
					<Section key={part} root={root} model={model} />
				))}
			</div>
			<div data-coding-browse="">
				{pinned && !visible.includes(pinned) ? <FoldedPins>{pinned.content}</FoldedPins> : null}
				{visible.map(({ part, content }) => (
					<section key={part} data-coding-section={part}>
						{content}
					</section>
				))}
			</div>
		</nav>
	);
}

/** Own only the Coding rail and its footer. The host supplies chrome, search, navigation and preference storage. */
export function registerLeft(self: FacetSelf) {
	collect(self, Translations, messages.translations);
	preferenceView(self, {
		preference: SidebarColors,
		title: messages.message("colors"),
		group: chromeMessages.message("appearance"),
		component: SidebarColorPicker,
	});
	preferenceView(self, {
		preference: SessionPlacement,
		title: messages.message("placement"),
		group: chromeMessages.message("appearance"),
		component: SessionPlacementPicker,
	});
	collect(self, Components, [
		componentOf(RailView, ProjectRail, { replaces: true }),
		componentOf(RailFootView, SidebarFoot, { replaces: true }),
	]);
}
