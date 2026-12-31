import { defineFacet } from "@earendil-works/pi-roam/v1";
import { registerComposer } from "./src/composer/index.tsx";
import { registerRight } from "./src/right/index.tsx";
import { registerLeft } from "./src/left/index.tsx";

import { registerSettings } from "./src/settings/index.tsx";

/** Register the Frame controls on the host's existing workspace models. */
export default defineFacet((_host, self) => {
	registerLeft(self);
	registerSettings(self);
	registerRight(self);
	registerComposer(self);
});
