import { INPUT_ENTRY, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { ChatEntry, type EntriesPage } from "@earendil-works/pi-roam/v1/sessions";
import type { EntryRecord } from "@earendil-works/pi-roam/v1/web";

type EntryId = EntryRecord["id"];

/** Public words from one committed entry. No tool data, reasoning or expanded context. */
export type Message = { readonly id: EntryId; readonly text: string; readonly prompt: boolean };

/** One contiguous window, with the next inclusive page bound and newest ID (including non-message entries). */
export type History = {
	readonly before?: EntryId;
	readonly last?: EntryId;
	readonly rows: readonly Message[];
};

/** AgentConversation carries Durable records as unknown; read only the fields the outline uses. */
function record(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}

function list(value: unknown): value is readonly unknown[] {
	return Array.isArray(value);
}

function entryId(value: unknown): value is EntryId {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function idOf(entry: unknown) {
	return record(entry) && entryId(entry.id) ? entry.id : undefined;
}

/** The harness owns the layout of sender, digest and expansion blocks in its input records. */
function messages(items: readonly unknown[]): Message[] {
	const rows: Message[] = [];
	for (const item of items) {
		if (!record(item)) continue;
		const { id, kind, data, model } = item;
		if (!entryId(id)) continue;
		if (kind === ChatEntry.kind && record(data) && typeof data.said === "string") {
			rows.push({ id, prompt: true, text: data.said });
			continue;
		}
		const prompt = kind === "pi.user" || kind === INPUT_ENTRY;
		if (!prompt && kind !== "pi.assistant") continue;
		const message = list(model) ? model[0] : undefined;
		if (!record(message) || message.role !== (prompt ? "user" : "assistant")) continue;
		const content = message.content;
		let parts = list(content) ? content : [{ type: "text", text: content }];
		if (kind === INPUT_ENTRY) {
			const entry = { kind, data };
			if (!record(data) || inputAuthor(entry)?.kind !== "person") continue;
			parts = saidParts(parts, entry);
		}
		const text = parts
			.flatMap((part) => (record(part) && part.type === "text" && typeof part.text === "string" ? [part.text] : []))
			.join("\n\n")
			.trim();
		if (prompt || text) rows.push({ id, prompt, text: text || "Attachment" });
	}
	return rows;
}

/** Append only new commits; if a reconnect skipped the overlap, restart from the fresh window. */
export function conversation(view: unknown, previous?: History): History | undefined {
	if (!record(view) || !list(view.entries)) return undefined;
	const { entries, before } = view;
	const last = idOf(entries.at(-1));
	if (previous && previous.last === last) return previous;
	if (previous?.last !== undefined) {
		const overlap = entries.findIndex((entry) => idOf(entry) === previous.last);
		if (overlap >= 0) return { ...previous, last, rows: previous.rows.concat(messages(entries.slice(overlap + 1))) };
	}
	return { before: entryId(before) ? before : undefined, last, rows: messages(entries) };
}

/** Descending queries still return items oldest first. Stop on an empty or non-advancing page. */
export function prepend(history: History, page: EntriesPage): History {
	const first = idOf(page.items[0]);
	if (!first || !history.before || first > history.before) return { ...history, before: undefined };
	const bound = first - 1;
	return {
		...history,
		before: page.more && entryId(bound) ? bound : undefined,
		rows: messages(page.items).concat(history.rows),
	};
}
