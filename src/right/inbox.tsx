import { RequestInbox } from "@earendil-works/pi-roam/v1";
import { InboxIcon, PageConnection, useAction, useHeld, useMe, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { CommandMenu, commandsAt, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useMemo, useState } from "react";
import { attention } from "./model.ts";
import styles from "./right.module.css";

/** Only a person has an Inbox. The command remains the host's: never construct an address for it. */
export function Inbox() {
	const me = useMe();
	return me?.kind === "person" ? <InboxButton key={me.person} /> : null;
}

/**
 * RequestInbox.count has the membership of actionablePage. A new revision, connection or hold
 * invalidates the last count immediately, even while the previous call is still in flight.
 */
function useWaiting() {
	const hold = useHeld(RequestInbox, {}, ["revision"]);
	const connection = useRegistry(PageConnection);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const read = useMemo(() => ({ held, revision, connection }), [held, revision, connection]);
	const [answer, setAnswer] = useState<{ read: typeof read; count: number }>();
	const { overlap } = useAction(held);
	useEffect(() => {
		const { held, connection } = read;
		if (!held || (connection !== undefined && connection !== "connected")) return;
		let current = true;
		void overlap((ctx) => held.plain.count({}, ctx)).then((reply) => {
			if (current && reply.kind === "done") setAnswer({ read, count: reply.value });
		});
		return () => {
			current = false;
		};
	}, [read, overlap]);
	return answer?.read === read ? answer.count : undefined;
}

/** Resolve the command on the press in this item's scope; it may have changed since render. */
function InboxButton() {
	const { badge, label } = attention(useWaiting());
	const menu = useRegistry(CommandMenu);
	return (
		<button
			className={styles.control}
			aria-label={label}
			title={label}
			type="button"
			onClick={(event) => {
				const open = commandsAt(event.currentTarget).find((entry) => entry.command === "pi.coding.open-inbox");
				if (open) runCommand(open.command, () => open.handler.run(undefined), menu);
			}}
		>
			<InboxIcon />
			<span className={styles.caption}>Inbox</span>
			{badge ? <span className={styles.badge}>{badge}</span> : null}
		</button>
	);
}
