import { Sidebar } from "@earendil-works/elanor-react";
import {
	DockToRightIcon,
	homePath,
	InboxIcon,
	PiMark,
	SettingsIcon,
	useLinkHref,
	useMe,
} from "@earendil-works/pi-roam/v1/web";
import type { RailFootModel } from "@earendil-works/pi-roam/v1/web/coding";

import { MeModalRoute, PersonInitial } from "@earendil-works/pi-roam/v1/web/chrome";
import { useModalRouteHref } from "@earendil-works/pi-roam/v1/web/kit";
import { deviceSettings } from "./device.ts";

/** Use Roam's account route so the drawer gives way to the same personal settings sheet. */
function PhoneAccount() {
	const me = useMe();
	const href = useModalRouteHref();
	return me?.kind === "person" ? (
		<a
			className="frame-foot__control"
			href={href(MeModalRoute)}
			data-account=""
			aria-label={`${me.name}, your settings`}
		>
			<PersonInitial name={me.name} size="small" />
		</a>
	) : null;
}

/** Draws navigation controls without reading or changing the person's stored Things preference. */
export function SidebarFoot({ model }: { readonly model: RailFootModel }) {
	const href = useLinkHref();
	const open = deviceSettings(window);
	const compact = model.frame.kind === "sidebar" && model.frame.collapsed;
	return (
		<div className={`frame-foot${compact ? " frame-foot--compact" : ""}`} data-coding-rail-foot="">
			<a aria-label="Home" className="frame-foot__control" href={href(homePath([]))}>
				<PiMark size={20} />
			</a>
			{model.frame.kind === "sidebar" ? (
				<Sidebar.Trigger
					data-coding-rail-collapse=""
					aria-label={compact ? "Expand sidebar" : "Collapse sidebar"}
					aria-expanded={!compact}
					className="frame-foot__control"
				>
					<DockToRightIcon aria-hidden="true" />
				</Sidebar.Trigger>
			) : null}
			{model.inbox === undefined ? null : (
				<button
					aria-label={model.inbox.label}
					aria-pressed={model.inbox.pressed}
					className="frame-foot__control"
					data-coding-inbox-entry=""
					onClick={model.inbox.toggle}
					title={model.inbox.tip}
					type="button"
				>
					<InboxIcon aria-hidden="true" />
					{model.inbox.waiting ? <span className="frame-foot__badge" data-coding-inbox-badge="" /> : null}
				</button>
			)}
			{model.frame.kind === "drawer" ? <PhoneAccount /> : null}
			{model.settings === undefined ? null : (
				<button
					aria-label="Settings"
					aria-pressed={model.settings.pressed}
					className="frame-foot__control frame-foot__settings"
					data-coding-pi-settings={model.settings.pressed ? "on" : "off"}
					onClick={model.settings.toggle}
					title="Settings"
					type="button"
				>
					<SettingsIcon aria-hidden="true" />
					{compact ? null : <span>Settings</span>}
				</button>
			)}
			{open === undefined ? null : (
				<button
					type="button"
					aria-label="Device settings"
					title="Device settings"
					className="frame-foot__control frame-foot__settings"
					onClick={open}
				>
					{compact ? <SettingsIcon aria-hidden="true" /> : <span>Device settings</span>}
				</button>
			)}
		</div>
	);
}
