import assert from "node:assert/strict";
import { test } from "node:test";
import { quotedPassage } from "../src/composer/passage.ts";

// A selected phrase is a text quote, never the whole answer or a deduplicated quote chip.
test("each passage ends with a fresh paragraph", () => {
	assert.equal(quotedPassage("  Test sunrise.  ", false), "> Test sunrise.\n\n");
});

// Interior paragraphs stay inside the quote; pasted line endings must not leak into the draft.
test("prefixes even blank lines inside a passage", () => {
	assert.equal(quotedPassage("Early.\r\n\r\nLate.", false), "> Early.\n>\n> Late.\n\n");
});

// A selection of spaces alone should not enable a Quote action.
test("ignores an empty selection", () => {
	assert.equal(quotedPassage(" \n\t", false), undefined);
});

// Preserve indentation, including on line one. A literal fence must not close the block.
test("quotes code inside a longer fence than the selected backticks", () => {
	assert.equal(quotedPassage("  line\n```\nnext", true), "> ````\n>   line\n> ```\n> next\n> ````\n\n");
});
