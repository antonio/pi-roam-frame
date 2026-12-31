import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { phoneButtons, sections } from "./src/settings/preferences.ts";

/** Register the versioned settings used by both desktop and phone. */
export default defineFacet((_host, self) => {
	self.contribute(Preferences, [sections.right, sections.add, ...Object.values(phoneButtons)]);
});
