import { defineFacet } from "@earendil-works/pi-roam/v1";
import { registerLeft } from "./src/left/index.tsx";

/** Register the Frame controls on the host's existing workspace models. */
export default defineFacet((_host, self) => {
	registerLeft(self);
});
