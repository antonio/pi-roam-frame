import { Composer } from "@earendil-works/elanor-react";
import { collect, type FacetSelf } from "@earendil-works/pi-roam/v1";
import { shownChoice, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { ConversationChoice } from "@earendil-works/pi-roam/v1/sessions";
import { Components, componentOf, useHeld, useNarrowViewport } from "@earendil-works/pi-roam/v1/web";
import {
	type ComposerButtonProps,
	ComposerFooterView,
	type ComposerFooterViewProps,
	composerPart,
} from "@earendil-works/pi-roam/v1/web/transcript";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { frame } from "../../plugin.ts";
import styles from "./composer.module.css";
import { selectedPassage } from "./passage.ts";

/** Live editor controls paired with the session they edit. */
type Mounted = { readonly element: HTMLDivElement; readonly where: ComposerButtonProps["where"] };
/** Display-only parts of the host footer; keep a single model picker. */
type Figures = Pick<ComposerFooterViewProps, "figures" | "location">;

/** Placements within a single dock, not a page-wide active composer or draft store. */
const Dock = createContext<{
	readonly inPanel: boolean;
	readonly tools: Mounted | null;
	readonly place: (tools: Mounted | null) => void;
	readonly details: Figures | null;
	readonly show: (details: Figures | null) => void;
} | null>(null);

/** Wrap one dock's children and the panel belonging to that dock. */
export function ComposerScope({ children, inPanel }: { readonly children: ReactNode; readonly inPanel: boolean }) {
	const [tools, place] = useState<Mounted | null>(null);
	const [details, show] = useState<Figures | null>(null);
	const dock = useMemo(() => ({ tools, place, details, show, inPanel }), [tools, details, inPanel]);
	return <Dock value={dock}>{children}</Dock>;
}

/** Outside the composer's event tree, so Escape here cannot invoke its Stop shortcut. */
export function SessionDetails() {
	const dock = useContext(Dock);
	if (!dock?.tools || !dock.details) return null;
	return (
		<div className={styles.details} data-frame-session-details="">
			<Model where={dock.tools.where} />
			<div className={styles.usage}>
				<span>Context · Session cost (including subagents)</span>
				{dock.details.figures}
			</div>
			{dock.details.location && <div className={styles.location}>{dock.details.location}</div>}
		</div>
	);
}

const choiceRead: readonly ["model"] = ["model"];

/** Read only the committed choice. Never mount a second picker with the same imperative ref. */
function Model({ where: { session, conversation } }: Pick<ComposerButtonProps, "where">) {
	const params = session && conversation ? { session, conversation } : undefined;
	const choice = useHeld(ConversationChoice, params, choiceRead);
	const model = choice.kind === "ready" ? choice.held.data.model : undefined;
	const offered = useSessionModels(session, "own");
	const display = model && offered.kind === "ready" ? shownChoice(offered.rows, model) : undefined;
	return (
		<dl className={styles.model}>
			<dt>Model</dt>
			<dd>{model === null ? "None" : (display?.name ?? model?.model ?? "–")}</dd>
			<dt>Reasoning</dt>
			<dd>{display?.thinking ?? "–"}</dd>
		</dl>
	);
}

/** Move the native picker, not a copy, beside Send. Figures are host-owned live views,
 * so opening the panel doesn't require a second transcript reader or token estimator. */
function Footer(props: ComposerFooterViewProps) {
	const dock = useContext(Dock);
	const show = dock?.show;
	const { figures, location } = props;
	const narrow = useNarrowViewport();
	useLayoutEffect(() => {
		if (!show) return;
		show({ figures, location: narrow ? location : null });
		return () => show(null);
	}, [show, figures, location, narrow]);
	if (!narrow || !dock?.tools) return <props.BuiltIn {...props} />;
	return createPortal(
		<>
			<div className={styles.pickers}>{props.pickers}</div>
			{!dock.inPanel && location}
			{figures}
		</>,
		dock.tools.element,
	);
}

/** React to the host's keyboard dismissal signal, including Android Back which
 * leaves the editor focused. The host still owns blur, persistence and submission. */
function useDismissKeyboard(anchor: React.RefObject<HTMLElement | null>) {
	const narrow = useNarrowViewport();
	useEffect(() => {
		const panel = anchor.current?.closest("[data-composer]");
		if (!narrow || !panel) return;
		const observer = new MutationObserver(() => {
			if (!panel.hasAttribute("data-keyboard-up")) panel.querySelector<HTMLElement>("[data-message]:focus")?.blur();
		});
		observer.observe(panel, { attributeFilter: ["data-keyboard-up"] });
		return () => observer.disconnect();
	}, [anchor, narrow]);
}

/** Quote is a native editor insertion, in the tap handler so iOS can raise the keyboard.
 * Only eligibility is retained; losing the selection or moving sessions invalidates it. */
function Tools({ where, focus }: ComposerButtonProps) {
	const anchor = useRef<HTMLDivElement>(null);
	const place = useContext(Dock)?.place;
	const actions = Composer.useActions();
	const [offered, setOffered] = useState(false);
	const mount = useCallback(
		(node: HTMLDivElement | null) => {
			anchor.current = node;
			place?.(node && { element: node, where });
		},
		[place, where],
	);
	useDismissKeyboard(anchor);
	useLayoutEffect(() => {
		const node = anchor.current;
		if (!node) return;
		const update = () => setOffered(selectedPassage(node, where) !== undefined);
		update();
		node.ownerDocument.addEventListener("selectionchange", update);
		return () => node.ownerDocument.removeEventListener("selectionchange", update);
	}, [where]);
	const quote = () => {
		if (!anchor.current) return;
		const passage = selectedPassage(anchor.current, where);
		if (passage && actions.insert(passage, { startLine: true, at: "end" })) focus();
	};
	return (
		<>
			{offered && (
				<button
					type="button"
					className={styles.quote}
					data-frame-quote=""
					aria-label="Quote selection"
					onPointerDown={(event) => event.preventDefault()}
					onMouseDown={(event) => event.preventDefault()}
					onClick={quote}
				>
					Quote
				</button>
			)}
			<div data-frame-tools="" className={styles.tools} ref={mount} />
		</>
	);
}

/** The start screen's composer has no conversation. Leave its controls alone. */
function SessionTools(props: ComposerButtonProps) {
	return props.where.session && props.where.conversation ? <Tools {...props} /> : null;
}

/** Keep the original SessionComposer, Composer, answer actions and dock. */
export function registerComposer(self: FacetSelf): void {
	collect(self, Components, [componentOf(ComposerFooterView, Footer, { replaces: true })]);
	composerPart(self, { slot: "controls", part: frame.id("reply"), component: SessionTools });
}
