import { execFileSync } from "node:child_process";
import { mutationTargets } from "./mutation-targets.ts";

/** Compare tracked working files to the PR's merge base, including uncommitted edits locally. */
function git(...args: string[]): string {
	return execFileSync("git", args, { encoding: "utf8" });
}

const base = process.env.MUTATION_BASE ?? "main";
const ancestor = git("merge-base", base, "HEAD").trim();
const files = git("diff", "--name-only", "-z", "--diff-filter=ACMR", ancestor).split("\0");
const mutate = mutationTargets(files, (path) => git("diff", "--unified=0", ancestor, "--", path));
if (mutate.length === 0) {
	console.log(`No changed production TypeScript lines since ${base}.`);
} else {
	console.log(`Checking a sample of ${mutate.length} changed production lines since ${base}.`);
	const { Stryker } = await import("@stryker-mutator/core");
	await new Stryker({
		mutate,
		testRunner: "command",
		commandRunner: { command: "npm test" },
		reporters: ["progress", "clear-text"],
		concurrency: 2,
		coverageAnalysis: "off",
	}).runMutationTest();
}
