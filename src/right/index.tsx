import { Drawer } from "@earendil-works/elanor-react";
import { collect, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import {
	ArrowBackIcon,
	CloseIcon,
	Components,
	componentOf,
	createPortal,
	DockToRightIcon,
	plugin,
	useNarrowViewport,
	usePageSlot,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import {
	MeModalRoute,
	TitleBarItem,
	TitleBarTitle,
	TitleBarView,
	type TitleBarViewProps,
} from "@earendil-works/pi-roam/v1/web/chrome";
import {
	CodingScreenTitle,
	type CodingScreenTitleProps,
	RailOpenItem,
	SessionStripView,
	useDrawerSwipe,
	type SessionTabs,
	useSessionTabs,
} from "@earendil-works/pi-roam/v1/web/coding";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useDrawingApp, useHostedView, useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { TranscriptColumn, TranscriptDock, type TranscriptDockProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { useEffect, useId, useRef, useState } from "react";
import { frame } from "../../plugin.ts";

import { ComposerScope } from "../composer/index.tsx";
import { useArrangement } from "../settings/index.tsx";
import { phoneButtons } from "../settings/preferences.ts";
import { Inbox } from "./inbox.tsx";
import { isChatDock, returnTarget } from "./model.ts";
import styles from "./right.module.css";
import { PanelContent, useSessionNames, Views } from "./views.tsx";

const itemId = frame.id("session-tools");
const expanded = plugin(frame.name).pageSlot<boolean>("session-panel", { initial: true });
/** The live set of views supplied by the session area. */
type TabsProps = { readonly tabs: SessionTabs };

/** Install the single session control. The native pane layout and its bands retain all their handlers. */
export function registerRight(self: FacetSelf) {
	collect(self, Components, [
		componentOf(TranscriptDock, Dock, { replaces: true }),
		componentOf(SessionStripView, Strip, { replaces: true }),
		componentOf(TitleBarView, Bar, { replaces: true }),
		componentOf(CodingScreenTitle, ScreenTitle, { replaces: true }),
	]);
}

/** If a gesture is unavailable, the session title still reaches the visibility controls. */
function PhoneTitle({ name }: { readonly name: string }) {
	const [left] = usePreference(phoneButtons.left);
	const [right] = usePreference(phoneButtons.right);
	const href = useModalRouteHref();
	return (
		<span className={styles.title} data-coding-title="session">
			{left && right ? (
				name
			) : (
				<a href={href(MeModalRoute, ["interface"])} aria-label={`${name}, customize sidebar buttons`}>
					{name}
				</a>
			)}
		</span>
	);
}

/** Reserve the narrow title for the session. The drawer gives both names in full. */
function ScreenTitle({ shows, BuiltIn }: CodingScreenTitleProps) {
	const { session } = useSessionNames();
	const phone = useNarrowViewport();
	return phone && session && shows.kind === "session" ? (
		<TitleBarTitle title={<PhoneTitle name={session} />} />
	) : (
		<BuiltIn shows={shows} />
	);
}

/** Only move the account when Coding supplies the ordinary phone rail, never the host’s shared menu. */
function Bar(model: TitleBarViewProps) {
	const { BuiltIn, items, account } = model;
	const tools = items.find((item) => item.id === itemId);
	const [left] = usePreference(phoneButtons.left);
	const phoneRail = model.form === "phone" ? items.find((item) => item.id === RailOpenItem) : undefined;
	// Both Roam and Frame keep the phone drawer mounted. Use the host account
	// itself so its route, accessibility label and sign-in state stay native.
	const [foot, setFoot] = useState<HTMLElement | null>(null);
	useEffect(() => {
		if (!phoneRail) {
			setFoot(null);
			return;
		}
		// The portal can attach after the title bar when returning from desktop.
		// Stop watching as soon as the drawer's footer is available.
		const observer = new MutationObserver(locate);
		/** Move the account only once the mounted phone footer can accept it. */
		function locate() {
			const next = document.querySelector<HTMLElement>("[data-coding-drawer-kept] [data-coding-rail-foot]");
			if (!next) return;
			observer.disconnect();
			setFoot(next);
		}
		observer.observe(document.body, { childList: true, subtree: true });
		locate();
		return () => observer.disconnect();
	}, [phoneRail]);
	// Roam moves an item's live container into the row. Omitting an already placed item doesn't detach it.
	const parked = tools && !left ? phoneRail : undefined;
	if (!tools && !phoneRail) return <BuiltIn {...model} />;
	return (
		<BuiltIn
			{...model}
			items={items.filter((item) => item !== tools && item !== parked)}
			home={parked ? <span hidden>{parked.node}</span> : model.home}
			account={
				<>
					{tools?.node}
					{phoneRail && foot?.isConnected ? createPortal(account, foot) : account}
				</>
			}
		/>
	);
}

/** Only the top-level Coding app can fill the window's bar. Hosted session frames keep a local trigger. */
function useOwnBar() {
	const app = useDrawingApp();
	const hosted = useHostedView();
	return app === CodingApp && !hosted;
}

/** Coding keeps Chat mounted behind every phone view. Its dock owns the drawer, not the strip. */
function Strip({ tabs }: TabsProps) {
	return useOwnBar() ? null : <Phone tabs={tabs} local />;
}

/** Preserve the dock contract even outside Coding (subagents, onboarding and hosted transcripts). */
function Dock({ children }: TranscriptDockProps) {
	const tabs = useSessionTabs();
	const phone = useNarrowViewport();
	const top = useOwnBar();
	const main = top && tabs && isChatDock(children);
	const arrange = useArrangement("right");
	const inPanel = Boolean(main && arrange(["frame.details"], (id) => id).length);
	return (
		<ComposerScope inPanel={inPanel}>
			<TranscriptColumn>
				<div data-main-foot="" data-frame-phone-dock={main && phone ? "" : undefined} className={styles.dock}>
					{children}
				</div>
			</TranscriptColumn>
			{main && tabs ? phone ? <Phone tabs={tabs} /> : <Desktop tabs={tabs} /> : null}
		</ComposerScope>
	);
}

/** A sibling of the entire pane grid, not another pane and not a child of the focused group. */
function Desktop({ tabs }: TabsProps) {
	const [open, setOpen] = usePageSlot(expanded);
	const [area, setArea] = useState<HTMLElement | null>(null);
	const { session } = useSessionNames();
	const panel = useId();
	const label = open ? "Hide session panel" : "Show session panel";
	// The parent area attaches its ref after the dock’s own layout effects.
	useEffect(() => {
		setArea(tabs.area.current);
	}, [tabs.area]);
	return (
		<>
			{session ? <TitleBarTitle title={<span className={styles.title}>{session}</span>} /> : null}
			<TitleBarItem id={itemId}>
				<Inbox />
				<button
					type="button"
					className={styles.control}
					title={label}
					aria-label={label}
					aria-expanded={open}
					aria-controls={open ? panel : undefined}
					onClick={() => setOpen(!open)}
				>
					<DockToRightIcon className={styles.mirror} />
				</button>
			</TitleBarItem>
			{open && area
				? createPortal(
						<aside className={styles.panel} id={panel} aria-label="Session panel">
							<PanelContent tabs={tabs} />
						</aside>,
						area,
					)
				: null}
		</>
	);
}

/** Both the button and the native one-finger drag open the same history-aware sheet. */
function Phone({ tabs, local = false }: TabsProps & { readonly local?: boolean }) {
	const sheet = useSheet();
	const open = sheet.isOpen("views");
	const chat = returnTarget(tabs.views);
	const [right] = usePreference(phoneButtons.right);
	const showButton = local || right;
	const reveal = () => sheet.open("views");
	const swipe = useDrawerSwipe({ side: "end", within: tabs.area, enabled: !local, open, onOpen: reveal });
	const opening = open || swipe.swiping;
	const trigger = useRef<HTMLButtonElement>(null);
	const tools = (
		<div className={styles.tools}>
			{chat ? (
				<button
					type="button"
					title="Back to Chat"
					aria-label="Back to Chat"
					className={styles.control}
					onClick={() => tabs.show(chat.pane)}
				>
					<ArrowBackIcon />
				</button>
			) : null}

			{local ? null : <Inbox />}
			{showButton && (
				<button
					ref={trigger}
					type="button"
					title="Open session panel"
					aria-label="Open session panel"
					aria-haspopup="dialog"
					aria-expanded={open}
					className={styles.control}
					onClick={reveal}
				>
					<DockToRightIcon className={styles.mirror} />
				</button>
			)}
		</div>
	);
	return (
		<>
			{local ? tools : <TitleBarItem id={itemId}>{tools}</TitleBarItem>}
			<Drawer.Root
				open={opening}
				swipeDirection="right"
				onOpenChange={(next) => {
					if (!next) sheet.close();
				}}
			>
				<Drawer.Portal keepMounted>
					<Drawer.Backdrop ref={swipe.backdrop} />
					<Drawer.Viewport>
						<Drawer.Popup
							data-frame-session-drawer=""
							className={styles.drawer}
							ref={swipe.popup}
							initialFocus={swipe.swiping ? false : undefined}
							finalFocus={showButton ? trigger : false}
						>
							{opening && (
								<>
									<div className={styles.head}>
										<Drawer.Title>Session panel</Drawer.Title>
										<button
											className={styles.control}
											type="button"
											aria-label="Close session panel"
											onClick={sheet.close}
										>
											<CloseIcon />
										</button>
									</div>
									{local ? (
										<Views tabs={tabs} dismiss={sheet.close} />
									) : (
										<PanelContent tabs={tabs} dismiss={sheet.close} />
									)}
								</>
							)}
						</Drawer.Popup>
					</Drawer.Viewport>
				</Drawer.Portal>
			</Drawer.Root>
		</>
	);
}
