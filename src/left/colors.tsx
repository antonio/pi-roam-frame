import { useMessages } from "@earendil-works/pi-roam/v1/web";
import {
	PreferenceChoice,
	type PreferenceControlProps,
	usePreference,
} from "@earendil-works/pi-roam/v1/web/preferences";
import { useEffect } from "react";
import { messages, SessionPlacement, SidebarColors } from "./preferences.ts";
import { colorWorkspaces, hasWorkspace } from "./workspace-colors.ts";

/** Offers the personal color modes using Pi's native, persisted preference control. */
export function SidebarColorPicker(named: PreferenceControlProps) {
	const [value, set] = usePreference(SidebarColors);
	const { t } = useMessages(messages);
	return (
		<PreferenceChoice
			{...named}
			data={{ "data-preference-choice": SidebarColors.name }}
			value={value}
			onPick={set}
			options={[
				{ value: "neutral", label: t("neutral") },
				{ value: "accent", label: t("accent") },
				{ value: "workspace", label: t("workspace") },
			]}
		/>
	);
}

/** Offers the person's choice of where new sessions enter a workspace. */
export function SessionPlacementPicker(named: PreferenceControlProps) {
	const [value, set] = usePreference(SessionPlacement);
	const { t } = useMessages(messages);
	return (
		<PreferenceChoice
			{...named}
			data={{ "data-preference-choice": SessionPlacement.name }}
			value={value}
			onPick={set}
			options={[
				{ value: "after", label: t("after") },
				{ value: "bottom", label: t("bottom") },
			]}
		/>
	);
}

/** Scope branch colors and DOM observation to this rail, including the host's kept phone drawer. */
export function useSidebarColors(container: React.RefObject<HTMLElement | null>) {
	const [mode] = usePreference(SidebarColors);
	useEffect(() => {
		const rail = container.current;
		if (!rail || mode !== "workspace") return;
		colorWorkspaces(rail);
		const observer = new MutationObserver((changes) => {
			if (changes.some(({ addedNodes, removedNodes }) => [...addedNodes, ...removedNodes].some(hasWorkspace)))
				colorWorkspaces(rail);
		});
		observer.observe(rail, { childList: true, subtree: true });
		return () => {
			observer.disconnect();
			for (const place of rail.querySelectorAll<HTMLElement>('[data-coding-item-of="place"]'))
				place.style.removeProperty("--sidebar-hue");
		};
	}, [container, mode]);
	return mode;
}
