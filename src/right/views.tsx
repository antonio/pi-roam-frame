import {
	AddIcon,
	ChatBubbleIcon,
	CloseIcon,
	DescriptionIcon,
	KeepIcon,
	useNames,
	usePageView,
} from "@earendil-works/pi-roam/v1/web";
import { sessionOf } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { SessionHere, type SessionTabs } from "@earendil-works/pi-roam/v1/web/coding";
import { useDrawnPage } from "@earendil-works/pi-roam/v1/web/kit";
import { SubagentsBar } from "@earendil-works/pi-roam/v1/web/subagents";
import { OpenConversationProvider, useOpenConversation } from "@earendil-works/pi-roam/v1/web/transcript";
import { useState } from "react";
import { SessionDetails } from "../composer/index.tsx";
import { Outline } from "../outline/index.tsx";
import { useArrangement } from "../settings/index.tsx";
import styles from "./right.module.css";

/** Closing a drawer is separate from moving the host's focus. Desktop moves leave the panel in place. */
type ViewsProps = { readonly tabs: SessionTabs; readonly dismiss?: () => void };

/** Use the address's path, not the rail's selection: filtering Work must not rename this session. */
export function useSessionNames() {
	const page = useDrawnPage(usePageView());
	const names = useNames();
	const path = page.kind === "app" ? page.path : [];
	const session = path.at(-1);
	const place = path.at(-2);
	return {
		id: session?.kind === SessionWorkspace.name ? sessionOf(session.workspace) : undefined,
		session: session && names.place(session.kind, session.name),
		place: place && names.place(place.kind, place.name),
	};
}

/** One scroll region for the same session content on either form. */
export function PanelContent(props: ViewsProps) {
	const { session, place, id } = useSessionNames();
	const openConversation = useOpenConversation();
	const arrange = useArrangement("right");
	const sections = [
		{ part: "frame.details", content: <SessionDetails /> },
		{ part: "frame.outline", content: <Outline close={props.dismiss} /> },
		{ part: "frame.views", content: <Views {...props} /> },
	];
	return (
		<div className={styles.content}>
			<div className={styles.names}>
				{place}
				<h2>{session}</h2>
			</div>
			{arrange(sections, (item) => item.part).map(({ part, content }) => (
				<div className={styles.section} key={part}>
					{content}
				</div>
			))}
			{props.dismiss && id ? (
				<div className={styles.people}>
					{/* Leave the sheet's history entry before replacing one side view with another. */}
					{openConversation && (
						<OpenConversationProvider
							value={(conversation) => {
								props.dismiss?.();
								openConversation(conversation);
							}}
						>
							<SubagentsBar session={id} />
						</OpenConversationProvider>
					)}
					<SessionHere session={id} />
				</div>
			) : null}
		</div>
	);
}

/** Shown means focused, not exclusively visible: the grid may have several active panes. */
export function Views({ tabs, dismiss }: ViewsProps) {
	return (
		<nav aria-label="Open views" className={styles.views}>
			<h3>Open views</h3>
			{tabs.views.map((view) => {
				const Icon = view.icon ?? (view.kind === "transcript" ? ChatBubbleIcon : DescriptionIcon);
				const keep = `Keep ${view.title}`;
				const close = `Close ${view.title}`;
				return (
					<div key={view.pane} className={styles.row}>
						<button
							type="button"
							aria-current={view.shown ? "true" : undefined}
							onClick={() => {
								dismiss?.();
								tabs.show(view.pane);
							}}
						>
							<Icon />
							<span>{view.title}</span>
							{view.unseen ? <small>New</small> : null}
						</button>
						{view.pending ? (
							<button type="button" aria-label={keep} title={keep} onClick={() => tabs.keep(view.pane)}>
								<KeepIcon />
							</button>
						) : null}
						{view.closable ? (
							<button type="button" aria-label={close} title={close} onClick={() => tabs.close([view.pane])}>
								<CloseIcon />
							</button>
						) : null}
					</div>
				);
			})}
			<AddView tabs={tabs} dismiss={dismiss} />
		</nav>
	);
}

/** Only Coding's eligible entries and unopened things; keep creation behind its own capability. */
function AddView({ tabs, dismiss }: ViewsProps) {
	const [open, setOpen] = useState(false);
	const { things, make } = tabs;
	const arrange = useArrangement("right");
	const entries = arrange(tabs.entries, (item) => item.part);
	if (entries.length === 0 && things.kind === "ready" && things.rows.length === 0 && !make) return null;
	return (
		<div className={styles.add}>
			<button type="button" aria-expanded={open} data-frame-add="" onClick={() => setOpen(!open)}>
				<AddIcon />
				Add view
			</button>
			{open && (
				<div data-frame-choices="">
					{entries.map(({ part, title, icon: Icon }) => (
						<button
							key={part}
							data-frame-part={part}
							type="button"
							onClick={() => {
								dismiss?.();
								tabs.open({ kind: "part", part });
							}}
						>
							<Icon />
							<span>{title}</span>
						</button>
					))}
					{things.kind === "loading" ? (
						<p>Loading things…</p>
					) : things.kind === "failed" ? (
						<p role="alert">{things.error}</p>
					) : (
						things.rows.map(({ thing, name }) => (
							<button
								key={thing}
								type="button"
								onClick={() => {
									dismiss?.();
									tabs.open({ kind: "thing", thing });
								}}
							>
								<DescriptionIcon />
								<span>{name}</span>
							</button>
						))
					)}
					{make ? (
						<button
							type="button"
							onClick={() => {
								dismiss?.();
								make();
							}}
						>
							<AddIcon />
							New thing…
						</button>
					) : null}
				</div>
			)}
		</div>
	);
}
