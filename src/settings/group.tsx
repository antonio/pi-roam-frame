import type { Preference } from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import {
	ArrowDownwardIcon,
	ArrowUpwardIcon,
	ErrorLine,
	RestartAltIcon,
	useAction,
	useHeld,
} from "@earendil-works/pi-roam/v1/web";
import { type PointerEvent, useState } from "react";
import { canHide, move, ordered, resetOrder, shown, visibility } from "./arrangement.ts";
import type { Row } from "./catalog.ts";
import type { Arrangement } from "./preferences.ts";
import styles from "./settings.module.css";

type GroupProps = {
	title: string;
	preference: Preference<Arrangement>;
	rows: Row[];
	phone: boolean;
};

/** Pointer capture keeps a touch drag on its handle. Never drop across a slot boundary. */
function dropTarget(event: PointerEvent<HTMLSpanElement>) {
	const source = event.currentTarget.closest("li");
	const destination = document.elementFromPoint(event.clientX, event.clientY)?.closest("li");
	if (source && destination && source.parentElement === destination.parentElement) return destination.dataset.part;
}

/** Only draw controls for a confirmed preference. One call at a time, no local guess to undo on refusal. */
export function Group({ title, preference, rows, phone }: GroupProps) {
	const [target, setTarget] = useState<string>();
	const hold = useHeld(MyPreferences, { key: preference.name }, ["current"]);
	const action = useAction(hold.kind === "ready" ? hold.held : undefined);
	if (hold.kind === "loading") return <p>Loading {title}…</p>;
	if (hold.kind === "failed") return <ErrorLine text={hold.error} />;
	if (hold.kind === "unavailable") return <ErrorLine text={hold.why ?? `${title} settings unavailable.`} />;
	const current = hold.held.data.current;
	const version = preference.version;
	if (current.version !== version) return <ErrorLine text={`${title} settings unavailable.`} />;
	const value = readPreferenceValue(preference, current);
	const save = (next: Arrangement) => {
		if (!action.pending) void action.run((ctx) => hold.held.plain.set({ version, value: next }, ctx));
	};
	const list = ordered([value], phone, rows, (row) => row.part);
	const parts = list.map((row) => row.part);
	const reorder = (from: number, to: number) => {
		if (from !== to && to >= 0 && to < list.length) save(move(value, phone, parts, from, to));
	};
	const customOrder = (phone ? value.phoneOrder : value.order).length > 0;
	return (
		<section aria-label={title} aria-busy={action.pending}>
			<div className={styles.heading}>
				<h3>{title}</h3>
				{customOrder && (
					<button
						type="button"
						aria-label={`Reset ${title} order`}
						aria-disabled={action.pending}
						onClick={() => save(resetOrder(value, phone))}
					>
						Reset order
					</button>
				)}
			</div>
			<ErrorLine text={action.error} />
			<ol className={styles.rows} key={phone ? "phone" : "shared"}>
				{list.map(({ part, label }, index) => {
					const reset = `Reset ${label} visibility`;
					return (
						<li key={part} data-part={part} data-drop={target === part}>
							{list.length > 1 && (
								<span
									className={styles.handle}
									aria-hidden="true"
									onPointerDown={(event) => {
										if (event.button === 0 && event.isPrimary && !action.pending)
											event.currentTarget.setPointerCapture(event.pointerId);
									}}
									onPointerMove={(event) => {
										if (event.currentTarget.hasPointerCapture(event.pointerId)) setTarget(dropTarget(event));
									}}
									onPointerUp={(event) => {
										if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
										const destination = dropTarget(event);
										if (destination) reorder(index, parts.indexOf(destination));
									}}
									onLostPointerCapture={() => setTarget(undefined)}
								>
									⠿
								</span>
							)}
							<label className={styles.label}>
								<input
									type="checkbox"
									disabled={!canHide(part)}
									aria-disabled={!canHide(part) || action.pending}
									checked={shown(value, phone, part)}
									onChange={(event) => save(visibility(value, phone, part, event.currentTarget.checked))}
								/>
								{label}
							</label>
							{canHide(part) && Object.hasOwn(phone ? value.phoneVisible : value.visible, part) && (
								<button
									title={reset}
									aria-label={reset}
									type="button"
									aria-disabled={action.pending}
									onClick={() => save(visibility(value, phone, part, undefined))}
								>
									<RestartAltIcon />
								</button>
							)}
							{list.length > 1 && (
								<>
									<button
										type="button"
										aria-label={`Move ${label} up`}
										aria-disabled={action.pending || index === 0}
										onClick={() => reorder(index, index - 1)}
									>
										<ArrowUpwardIcon />
									</button>
									<button
										type="button"
										aria-label={`Move ${label} down`}
										aria-disabled={action.pending || index === list.length - 1}
										onClick={() => reorder(index, index + 1)}
									>
										<ArrowDownwardIcon />
									</button>
								</>
							)}
						</li>
					);
				})}
			</ol>
		</section>
	);
}
