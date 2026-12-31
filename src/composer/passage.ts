import type { ComposerButtonProps } from "@earendil-works/pi-roam/v1/web/transcript";

/** Roam's text-quote format, not an answer chip (several passages may share an answer). */
export function quotedPassage(text: string, code: boolean): string | undefined {
	if (!text.trim()) return undefined;
	let body = text.replace(/\r\n?/g, "\n");
	if (code) {
		let length = 3;
		for (const ticks of body.matchAll(/`+/g)) length = Math.max(length, ticks[0].length + 1);
		const fence = "`".repeat(length);
		body = `${fence}\n${body}\n${fence}`;
	} else body = body.trim();
	return `${body
		.split("\n")
		.map((line) => (line ? `> ${line}` : ">"))
		.join("\n")}\n\n`;
}

/**
 * Only text from one finished answer in this composer's own transcript. Roam 1.12
 * wraps each transcript/composer pair (including a split's subagent) in AttachDrop.
 * Match the pair as well as both IDs; missing landmarks disable the offer. Read the
 * live selection again at activation, never from a cached range or clipboard.
 */
export function selectedPassage(anchor: HTMLElement, where: ComposerButtonProps["where"]): string | undefined {
	const selection = anchor.ownerDocument.getSelection();
	if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return undefined;
	const range = selection.getRangeAt(0);
	const common = range.commonAncestorContainer;
	const element = common instanceof Element ? common : common.parentElement;
	const markdown = element?.closest("[data-transcript-markdown]");
	const answer = markdown?.closest('[data-transcript-answer="final"]');
	const pair = answer?.closest("[data-attach-drop]");
	if (!pair || pair !== anchor.closest("[data-attach-drop]")) return undefined;
	const frame = anchor.closest("[data-coding-session], [data-transcript-session]");
	const session = frame?.getAttribute("data-coding-session") ?? frame?.getAttribute("data-transcript-session");
	if (
		!session ||
		session !== where.session ||
		answer?.closest("[data-transcript]")?.getAttribute("data-transcript") !== where.conversation
	)
		return undefined;
	// selection.toString() preserves rendered line breaks and link labels, not hidden URLs.
	return quotedPassage(selection.toString(), Boolean(element?.closest("pre")));
}
