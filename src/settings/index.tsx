import { collect, type FacetSelf, Translations } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	useAction,
	useMessageText,
	useNarrowViewport,
	useRegistry,
	ViewColumn2Icon,
} from "@earendil-works/pi-roam/v1/web";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { preferenceSection, usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { SessionParts } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import { frame } from "../../plugin.ts";
import { arrange } from "./arrangement.ts";
import { catalog } from "./catalog.ts";
import { Group } from "./group.tsx";
import { phoneButtons, sections } from "./preferences.ts";
import styles from "./settings.module.css";

const messages = frame.messages({ en: { title: "Interface" } }, "interface");

/** Adds the Interface pane to Your settings, independent of either sidebar. */
export function registerSettings(self: FacetSelf) {
	collect(self, Translations, messages.translations);
	preferenceSection(self, {
		name: "interface",
		title: messages.message("title"),
		icon: ViewColumn2Icon,
		component: Interface,
	});
}

/** Apply once per slot. Never pass the command menu, Settings, commands or already-open views. */
export function useArrangement(side: "left" | "right") {
	const [main] = usePreference(sections[side]);
	const [other] = usePreference(side === "left" ? sections.header : sections.add);
	return arrange([main, other], useNarrowViewport());
}

/** Bind one checkbox to its confirmed value. A failed write leaves the existing button in place. */
function PhoneButton({ side }: { readonly side: keyof typeof phoneButtons }) {
	const [on, save] = usePreference(phoneButtons[side]);
	const action = useAction();
	return (
		<>
			<label className={styles.label}>
				<input
					type="checkbox"
					data-frame-button={side}
					checked={on}
					disabled={action.pending}
					onChange={(event) => {
						const next = event.currentTarget.checked;
						void action.run((ctx) => save(next, ctx));
					}}
				/>
				{side === "left" ? "Show left sidebar button" : "Show right sidebar button"}
			</label>
			<ErrorLine text={action.error} />
		</>
	);
}

/** Both layouts can be edited from either device. Start on the layout currently in use. */
function Interface() {
	const rail = useRegistry(CodingRailSections);
	const parts = useRegistry(SessionParts);
	const text = useMessageText();
	const narrow = useNarrowViewport();
	const [phone, setPhone] = useState(narrow);
	const { header, left, right, add } = catalog(rail ?? [], parts ?? [], text);
	return (
		<div className={styles.editor}>
			<div className={styles.scope}>
				<button type="button" aria-pressed={!phone} onClick={() => setPhone(false)}>
					Shared
				</button>
				<button type="button" aria-pressed={phone} onClick={() => setPhone(true)}>
					Phone
				</button>
			</div>
			{phone && (
				<section aria-label="Phone header">
					<h3>Phone header</h3>
					<PhoneButton side="left" />
					<PhoneButton side="right" />
					<p>
						Swipe right for workspaces or left for session tools. Start inside the conversation, away from the
						edge. If you hide a button, tap the session title to restore it here.
					</p>
				</section>
			)}
			<p>
				{phone
					? "Phone follows Shared until you change an order or checkbox here. Reset to follow Shared again."
					: "Changes apply everywhere unless overridden on Phone."}{" "}
				Drag or use the arrows to reorder. Hiding a section keeps its commands.
			</p>
			{header.length > 0 && (
				<Group title="Left panel · Header" preference={sections.header} rows={header} phone={phone} />
			)}
			{left.length > 0 && <Group title="Left panel" preference={sections.left} rows={left} phone={phone} />}
			<Group title="Right panel" preference={sections.right} rows={right} phone={phone} />
			{add.length > 0 && <Group title="Add view" preference={sections.add} rows={add} phone={phone} />}
		</div>
	);
}
