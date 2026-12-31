/** Expose just the native host's fixed settings action, never a general message transport. */
export function deviceSettings(page: object): (() => void) | undefined {
	if (!("webkit" in page)) return;
	const { webkit } = page;
	if (typeof webkit !== "object" || !webkit || !("messageHandlers" in webkit)) return;
	const handlers = webkit.messageHandlers;
	if (typeof handlers !== "object" || !handlers || !("piFrameSettings" in handlers)) return;
	const bridge = handlers.piFrameSettings;
	if (typeof bridge !== "object" || !bridge || !("postMessage" in bridge) || typeof bridge.postMessage !== "function")
		return;
	const post = bridge.postMessage;
	return () => post.call(bridge, "open");
}
