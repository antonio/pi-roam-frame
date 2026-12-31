import { defineFacet } from "@earendil-works/pi-roam/v1";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";

/** This destination knows nothing about Frame. Its stable ID belongs to the contributing plugin. */
function Applications() {
	return <div data-trial-apps="">Applications</div>;
}

export default defineFacet((_host, self) => {
	self.contribute(CodingRailSections, [
		{ part: "fixture.garden.apps", slot: "body", order: 61, component: Applications },
	]);
});
