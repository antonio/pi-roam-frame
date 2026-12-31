import { type SessionId, sessionOf, withAbortSignal } from "@earendil-works/pi-roam/v1";
import { AgentConversation, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Access, useAction, useComponent, useHeld, usePageView } from "@earendil-works/pi-roam/v1/web";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { type SessionPartProps, TranscriptEntryLink } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type Dispatch,
	type KeyboardEvent,
	type MouseEvent,
	memo,
	type SetStateAction,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { conversation, type History, type Message, prepend } from "./history.ts";
import { destination, hits, turns } from "./navigation.ts";
import { useReadingPosition } from "./position.ts";
import "./outline.css";

/** A phone drawer dismisses after navigation; desktop remains visible. */
type Drawer = { close?: () => void };
type Target = SessionPartProps & Drawer;
type Reader = Access<typeof AgentConversation, "read">;

/** Search and prompt navigation inside the right drawer. Opening it never navigates. */
export function Outline({ close }: Drawer) {
	const page = usePageView();
	const last = page.kind === "app" ? page.path.at(-1) : undefined;
	const session = last?.kind === SessionWorkspace.name ? sessionOf(last.workspace) : undefined;
	const provider = useComponent(TranscriptEntryLink);
	return session && provider ? <Main key={session} session={session} close={close} /> : null;
}

/** A change of conversation discards all results and pending reads, even within one session. */
function Main({ session, close }: Drawer & { session: SessionId }) {
	const main = useMainConversation(session);
	if (main.kind !== "ready") return null;
	return <Feed key={main.main} session={session} conversation={main.main} close={close} />;
}

/** Read the live window under the person's grant. Losing Read unmounts the whole search. */
function Feed(target: Target) {
	const hold = useHeld(AgentConversation, { session: target.session, conversation: target.conversation }, ["view"]);
	const [cached, setHistory] = useState<History>();
	const held = hold.kind === "ready" ? hold.held : undefined;
	const history = conversation(held?.data.view, cached);
	if (history !== cached) setHistory(history);
	if (hold.kind === "loading") return <output>Loading conversation…</output>;
	if (!held?.can.read || !history) return <output>Conversation unavailable</output>;
	return <Search target={target} reader={held.can.read} history={history} setHistory={setHistory} />;
}

/** Let Roam handle the route (including distant entries and hidden Chat panes) and preserve modified clicks. */
function follow(event: MouseEvent<HTMLAnchorElement>, close?: () => void) {
	if (
		!event.defaultPrevented &&
		event.button === 0 &&
		!event.metaKey &&
		!event.ctrlKey &&
		!event.shiftKey &&
		!event.altKey
	)
		close?.();
}

/** Direction links always navigate by prompt, never by filtered search position. */
function Step({ target, row, earlier = false }: { target: Target; row?: Message; earlier?: boolean }) {
	const attr = earlier
		? { "data-prev-turn": "", "aria-label": "Earlier prompt" }
		: { "data-next-turn": "", "aria-label": "Later prompt" };
	const label = earlier ? "↑ Earlier" : "↓ Later";
	if (!row)
		return (
			<button type="button" {...attr} disabled>
				{label}
			</button>
		);
	return (
		<TranscriptEntryLink session={target.session} conversation={target.conversation} entry={row.id}>
			{(href) => (
				<a {...attr} href={href} data-pi-roam-reactivate="" onClick={(event) => follow(event, target.close)}>
					{label}
				</a>
			)}
		</TranscriptEntryLink>
	);
}

/** Keep even a match deep in a long response visible in the drawer. */
function excerpt(text: string, at: number, length: number) {
	const start = Math.max(0, at - 38);
	const end = at + length;
	const limit = end + (length ? 74 : 112);
	return (
		<>
			{start > 0 && "…"}
			{text.slice(start, at)}
			{length > 0 && <mark>{text.slice(at, end)}</mark>}
			{text.slice(end, limit)}
			{text.length > limit && "…"}
		</>
	);
}

/** Streaming changes the held view, but not the committed rows, so leave the result links mounted. */
type SearchProps = {
	target: Target;
	reader: Reader;
	history: History;
	setHistory: Dispatch<SetStateAction<History | undefined>>;
};

/** Read backward only for a search, an explicit request or a missing earlier turn. One page in flight. */
const Search = memo(function Search({ target, reader, history, setHistory }: SearchProps) {
	const [query, setQuery] = useState("");
	const needle = query.trim();
	const position = useReadingPosition();
	const rows = history.rows;
	const { earlier, current, later } = useMemo(() => turns(rows, position ?? Infinity), [rows, position]);
	const results = useMemo(() => hits(rows, needle), [rows, needle]);
	const [all, setAll] = useState(false);
	const [failed, setFailed] = useState(false);
	const before = !failed && (needle || all || !earlier) ? history.before : undefined;
	const { overlap } = useAction(reader);
	useEffect(() => {
		if (!before) return;
		const abort = new AbortController();
		void overlap((ctx) =>
			reader.entries({ maxEntry: before, order: "descending", limit: 100 }, withAbortSignal(abort.signal, ctx)),
		).then((result) => {
			if (abort.signal.aborted) return;
			if (result.kind === "failed") setFailed(true);
			else setHistory((old) => (old?.before === before ? prepend(old, result.value) : old));
		});
		return () => abort.abort();
	}, [before, overlap, reader, setHistory]);

	const input = useRef<HTMLInputElement>(null);
	const list = useRef<HTMLDivElement>(null);
	const links = useRef<(HTMLAnchorElement | null)[]>([]);
	const selected = useMemo(
		() => (needle ? 0 : results.findIndex((row) => row.id === current?.id)),
		[needle, results, current],
	);
	useLayoutEffect(() => {
		const box = list.current;
		if (!box || box.contains(document.activeElement)) return;
		const link = needle ? undefined : links.current[selected];
		box.scrollTop = link ? link.offsetTop - (box.clientHeight - link.offsetHeight) / 2 : 0;
	}, [selected, needle]);
	/** Focus moves only on explicit arrow keys. Enter in the field activates the first hit. */
	function key(event: KeyboardEvent, index: number) {
		if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
		if (index === -1 && event.key === "Enter") {
			event.preventDefault();
			links.current[0]?.click();
			return;
		}
		const next = destination(event.key, index, results.length);
		if (next === undefined) return;
		event.preventDefault();
		if (next < 0) input.current?.focus();
		else links.current[next]?.focus();
	}
	const count = results.length;
	let status = count ? "Prompt outline" : "No prompts";
	if (needle) status = count ? `${count} matching message${count === 1 ? "" : "s"}` : "No matches";
	if (before) status = "Loading earlier messages…";
	if (failed) status = "Could not load earlier messages";
	return (
		<nav data-frame-outline="" aria-label="Conversation outline">
			<div data-turn-nav="">
				<Step target={target} row={earlier} earlier />
				<Step target={target} row={later} />
			</div>
			<input
				ref={input}
				type="search"
				maxLength={500}
				data-turn-search=""
				aria-label="Search conversation"
				placeholder="Search conversation…"
				value={query}
				onChange={(event) => setQuery(event.target.value)}
				onKeyDown={(event) => key(event, -1)}
			/>
			<output>{status}</output>
			{failed && (
				<button type="button" onClick={() => setFailed(false)}>
					Retry
				</button>
			)}
			{!failed && history.before && !before && (
				<button type="button" onClick={() => setAll(true)}>
					Load earlier prompts
				</button>
			)}
			<div ref={list} data-turn-list="">
				{results.map((row, index) => (
					<TranscriptEntryLink
						key={row.id}
						session={target.session}
						conversation={target.conversation}
						entry={row.id}
					>
						{(href) => (
							<a
								ref={(link) => {
									links.current[index] = link;
								}}
								href={href}
								data-pi-roam-reactivate=""
								data-turn-hit=""
								aria-current={row.id === current?.id ? "true" : undefined}
								onClick={(event) => follow(event, target.close)}
								onKeyDown={(event) => key(event, index)}
							>
								{needle && <small>{row.prompt ? "Prompt" : "Pi"}</small>}
								{excerpt(row.text, row.at, needle.length)}
							</a>
						)}
					</TranscriptEntryLink>
				))}
			</div>
		</nav>
	);
});
