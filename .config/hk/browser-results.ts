import type { TestEvent } from "node:test/reporters";

/** Fail an empty or fully skipped browser run alongside Node's normal spec reporter. */
export default async function* browserResults(events: AsyncIterable<TestEvent>) {
	for await (const event of events) {
		if (event.type === "test:summary" && !event.data.file && event.data.counts.passed === 0) {
			process.exitCode = 1;
			yield "No passing browser tests.\n";
		}
	}
}
