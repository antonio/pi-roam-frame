import assert from "node:assert/strict";
import { cp, mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, type TestContext, test } from "node:test";
import { BACKGROUND_CONTEXT as ctx } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type Browser,
	callAnswer,
	DESKTOP,
	ids,
	openPage,
	owner,
	PHONE,
	TEST_MODEL_PROVIDER,
	testModelProvider,
	thingsStore,
	type Viewport,
} from "@earendil-works/pi-roam/v1/testing";

// Install the facets as a user plugin. Keep the repository's package metadata and test runner outside the plugin root.
const root = await mkdtemp(join(tmpdir(), "frame-trial-"));
const plugin = join(root, "frame");
before(async () => {
	for (const file of ["plugin.json", "plugin.ts", "server.ts", "web.tsx", "src"]) {
		await cp(file, join(plugin, file), { recursive: true });
	}
	await symlink(join(process.cwd(), "node_modules"), join(plugin, "node_modules"), "junction");
});
after(() => rm(root, { recursive: true, force: true }));

const editor = '[data-coding-session] [data-message][contenteditable="true"]';

/** An owner, a real project in the host's temporary home and a scripted model. No external account or shared session. */
async function trial(
	t: TestContext,
	viewport: Viewport,
	script = ["The timer starts at dawn. The test assumes a fixed offset from midnight.", "Checking sunrise."],
) {
	const page = await openPage({ plugins: [plugin, TEST_MODEL_PROVIDER], as: owner, viewport }, ctx);
	const { server, browser } = page;
	t.after(async () => {
		await page.close(ctx);
		assert.deepEqual(browser.errors, []);
		assert.deepEqual(server.errors, []);
	});
	const store = await thingsStore(server.host, ctx);
	const by = { kind: page.as.kind, person: page.as.person };
	const provider = await testModelProvider(server, { workspace: store.pi, by: page.as, script }, ctx);
	const project = await store.makeWorkspace(
		{
			workspace: store.pi,
			kind: Project.name,
			name: "Garden",
			input: { folder: ids.folder(server.home) },
			by,
		},
		ctx,
	);
	const session = await store.makeWorkspace(
		{
			workspace: project,
			kind: SessionWorkspace.name,
			name: "Review schedule",
			input: { model: { provider, model: "faux-1", thinking: "off" } },
			by,
		},
		ctx,
	);
	const address = `/w/${store.pi}/${project}/${session}?app=pi.coding.app`;
	return { page, browser, store, by, project, session, address };
}

/** Use the root menu and its Rename page. A stale command scope must not rename a different session. */
async function rename(browser: Browser) {
	await browser.click(".frame-palette [data-command-menu-button]");
	await browser.type("[data-command-menu] input", "Rename session");
	await browser.click('[data-command-row="Rename session"]');
	await browser.wait(
		`document.querySelector('[data-command-menu]')?.textContent.includes('New name for “Review schedule”')`,
	);
	await browser.type("[data-command-menu] input", "Review sunrise");
	await browser.click('[data-command-row="Rename to “Review sunrise”"]');
	await browser.wait(`!document.querySelector('[data-command-menu]')`);
}

// Design, Left: selecting a project changes Work, not the route. Opening a row then renaming updates Work and the phone title.
test(
	"Work opens the selected project's session and its command palette renames it",
	{ timeout: 120_000 },
	async (t) => {
		const { page, browser, store, by, project, session } = await trial(t, DESKTOP);
		const other = await store.makeWorkspace(
			{
				workspace: store.pi,
				kind: Project.name,
				name: "Orchard",
				input: { folder: ids.folder(page.server.home) },
				by,
			},
			ctx,
		);
		await store.makeWorkspace(
			{ workspace: other, kind: SessionWorkspace.name, name: "Plant pears", input: {}, by },
			ctx,
		);
		await page.open("/?app=pi.coding.app");
		await browser.click(`[data-project-choice="${other}"] [data-coding-row]`);
		await browser.wait(`document.querySelector('.frame-work')?.innerText.includes('Plant pears')`);
		const address = await browser.evaluate<string>("location.href");
		await browser.click(`[data-project-choice="${project}"] [data-coding-row]`);
		const row = `.frame-work [data-coding-row="${session}"]`;
		await browser.wait(`document.querySelector('${row}')?.innerText.includes('Review schedule')`);
		assert.equal(await browser.evaluate("location.href"), address);
		assert.doesNotMatch(await browser.text(".frame-work"), /Plant pears/);
		assert.match(await browser.text(".frame-palette"), /Command palette/);
		await browser.click(row);
		await browser.click(editor);
		assert.equal(
			await browser.evaluate(`document.querySelector('[data-coding-session]').dataset.codingSession`),
			session,
		);
		await rename(browser);
		await browser.wait(`document.querySelector('${row}')?.innerText.includes('Review sunrise')`);
		await browser.size(PHONE);
		await browser.wait(`document.querySelector('[data-title-bar]')?.innerText.includes('Review sunrise')`);
	},
);

// Design, Left: opening commands from the phone drawer dismisses only the drawer, retaining the active session's Rename.
test("phone command palette keeps the active session", { timeout: 120_000 }, async (t) => {
	const { page, browser, address, session } = await trial(t, PHONE);
	await page.open(address);
	await browser.settled(editor);
	await browser.click("[data-coding-rail-open]");
	await browser.settled("[data-coding-drawer] [data-frame-project-picker]");
	await browser.wait(`document.querySelector('[data-frame-project-picker]')?.textContent === 'Garden'`);
	assert.equal(await browser.text("[data-frame-project-picker]"), "Garden");
	await rename(browser);
	await browser.wait(`document.querySelector('[data-title-bar]')?.innerText.includes('Review sunrise')`);
	assert.equal(await browser.evaluate(`document.querySelector('[data-coding-drawer]') === null`), true);
	await browser.click("[data-coding-rail-open]");
	await browser.wait(
		`document.querySelector('[data-coding-drawer] .frame-work [data-coding-row="${session}"]')?.innerText.includes('Review sunrise')`,
	);
});

// Design, Right: the desktop panel collapses independently; the phone drawer launches a view and Back to Chat restores the draft.
test("session controls follow the same chat across desktop and phone", { timeout: 120_000 }, async (t) => {
	const { page, browser, session, by, store, address } = await trial(t, DESKTOP);
	await store.make(
		{
			workspace: session,
			kind: DocumentKind.name,
			name: "Watering plan",
			input: { markdown: "Check the pump." },
			by,
		},
		ctx,
	);
	await page.open(address);
	const panel = 'aside[aria-label="Session panel"]';
	await browser.wait(`document.querySelector('${panel}')?.innerText.includes('Review schedule')`);
	assert.match(await browser.text(panel), /Garden/);
	assert.equal(await browser.evaluate(`document.querySelectorAll('${panel}').length`), 1);
	await browser.settled(editor);
	await browser.screenshot("previews/desktop.png");
	await browser.click('[aria-label="Hide session panel"]');
	await browser.wait(`!document.querySelector('${panel}')`);
	await browser.settled(".frame-palette [data-command-menu-button]");
	await browser.click('[aria-label="Show session panel"]');
	await browser.settled(`${panel} [aria-label="Open views"] [data-frame-add]`);
	await browser.type(editor, "Draft for the garden");
	await browser.size(PHONE);
	const trigger = 'button[aria-label="Open session panel"]';
	await browser.settled(trigger);
	await browser.screenshot("previews/phone.png");
	await browser.click(trigger);
	await browser.settled('[aria-label="Close session panel"]');
	await browser.screenshot("previews/views.png");
	await browser.back();
	await browser.wait(`document.activeElement.matches('${trigger}[aria-expanded="false"]')`);
	await browser.wait("!document.querySelector('[aria-label=\"Close session panel\"]')");
	await browser.click(trigger);
	await browser.settled('[role="dialog"]:has([aria-label="Close session panel"])');
	const views = '[aria-label="Open views"]';
	await browser.settled(`${views} [data-frame-add]`);
	await browser.click(`${views} [data-frame-add]`);
	await browser.screenshot("previews/adding.png");
	assert.equal(
		await browser.evaluate(`document.querySelector('${views} [data-frame-add]')?.ariaExpanded === 'true'`),
		true,
		await browser.text(views),
	);
	await browser.wait(`!document.querySelector('${views} [data-frame-choices] p')`);
	assert.match(await browser.text(views), /Watering plan/);
	const plan = `[...document.querySelectorAll('${views} [data-frame-choices] button')].find(button => button.querySelector('span')?.textContent === 'Watering plan')`;
	await browser.wait(`${plan}?.checkVisibility({ visibilityProperty: true, opacityProperty: true })`);
	await browser.evaluate(`${plan}.focus()`);
	await browser.enter();
	await browser.wait(
		`document.querySelector('[data-markdown-documents-text]')?.innerText.includes('Check the pump.')`,
	);
	await browser.click('[aria-label="Back to Chat"]');
	await browser.settled(editor);
	assert.equal(await browser.text(editor), "Draft for the garden");
	assert.equal(
		await browser.evaluate(
			`document.querySelector('[data-markdown-documents-view]')?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) ?? false`,
		),
		false,
	);
});

// Design, preferences: a shared order and a hidden section survive reopening Coding, without losing commands.
test("Interface changes the rail's order and visibility", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, DESKTOP);
	await page.open(address);
	const projects = '[data-coding-section="frame.projects"]';
	const work = '[data-coding-section="frame.work"]';
	const archive = '[data-coding-section="pi.coding.archive-section"]';
	await browser.wait(`document.querySelector('${projects} ~ ${work}') && document.querySelector('${archive}')`);
	await browser.click("[data-title-bar] [data-account]");
	await browser.click('[data-me-section="interface"]');
	const ready = 'section[aria-label="Left panel"][aria-busy="false"]';
	await browser.click(`${ready} [aria-label="Move Work up"]`);
	await browser.wait(`document.querySelector('${ready} [data-part="frame.work"] ~ [data-part="frame.projects"]')`);
	await browser.click(`${ready} [data-part="pi.coding.archive-section"] input`);
	await browser.wait(
		`document.querySelector('${ready} [data-part="pi.coding.archive-section"] input:not(:checked)') && !document.querySelector('${archive}')`,
	);
	await browser.click("[data-me-close]");
	await browser.wait(`!document.querySelector('[data-me="modal"]')`);
	await page.open(address);
	await browser.wait(`document.querySelector('${work} ~ ${projects}')`);
	assert.equal(await browser.evaluate(`document.querySelectorAll('${archive}').length`), 0);
	await browser.click(editor);
	await browser.click(".frame-palette [data-command-menu-button]");
	await browser.type("[data-command-menu] input", "Archive session");
	await browser.settled('[data-command-row="Archive session"]');
});

// The outline searches committed replies as well as prompts and keeps desktop navigation open after a jump.
test("search a reply and follow its entry", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, DESKTOP);
	await page.open(address);
	await browser.type(editor, "When does the garden timer start?");
	await browser.click("[data-coding-session] [data-composer-send]");
	await browser.wait("document.querySelector('[data-transcript-answer=final]')?.textContent.includes('midnight')");
	await browser.type("[data-turn-search]", "fixed offset");
	await browser.wait("document.querySelector('[data-turn-hit] mark')?.textContent === 'fixed offset'");
	assert.match(await browser.text("[data-turn-hit]"), /fixed offset/);
	await browser.click("[data-turn-hit]");
	await browser.settled("[data-turn-search]");
});

// The header's zero state is still a usable route into Roam's own Inbox.
test("open the host Inbox from the phone header", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, PHONE);
	await page.open(address);
	const trigger = '[data-title-bar] button[aria-label="Inbox, 0 waiting"]';
	await browser.settled(trigger);
	assert.equal(await browser.evaluate(`document.querySelectorAll('${trigger}').length`), 1);
	await browser.click(trigger);
	await browser.settled("[data-coding-inbox]");
});

// The phone reading state is shorter than the editor, which keeps the model and usage usable.
test("expand the phone editor and dismiss without sending", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, PHONE);
	await page.open(address);
	await browser.settled(editor);
	await browser.evaluate("document.activeElement.blur()");
	const field = "[data-composer-field]";
	const send = "[data-composer-send]";
	const initial = await browser.box(field);
	assert.equal((await browser.box(send)).width, 0);
	await browser.type(editor, "Save this draft.");
	await browser.wait("document.querySelector('[data-composer-field] [data-figure=context]')?.checkVisibility()");
	await browser.screenshot("previews/writing.png");
	assert.ok((await browser.box(field)).height > initial.height);
	assert.ok((await browser.box(send)).width >= 40);
	await browser.evaluate("document.activeElement.blur()");
	await browser.wait("document.querySelector('[data-composer-send]')?.getBoundingClientRect().width===0");
	assert.equal(await browser.text(editor), "Save this draft.");
	assert.equal(await browser.evaluate("document.querySelectorAll('[data-transcript-user=own]').length"), 0);
	await browser.screenshot("previews/reading.png");
});

/** Select one sentence in the real finished answer, without relying on typography or pixel offsets. */
async function selectSentence(browser: Browser, text: string) {
	const body = '[data-transcript-answer="final"] [data-transcript-markdown]';
	await browser.wait(`document.querySelector('${body}')?.textContent.includes(${JSON.stringify(text)})`);
	await browser.evaluate(`(() => {
		const needle = ${JSON.stringify(text)};
		const root = document.querySelector('${body}');
		const start = root.textContent.indexOf(needle);
		const end = start + needle.length;
		const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		const range = document.createRange();
		let offset = 0;
		while (nodes.nextNode()) {
			const node = nodes.currentNode;
			const next = offset + node.length;
			if (offset <= start && start < next) range.setStart(node, start - offset);
			if (offset < end && end <= next) {
				range.setEnd(node, end - offset);
				const selection = getSelection();
				selection.removeAllRanges();
				selection.addRange(range);
				return;
			}
			offset = next;
		}
		throw new Error('Missing sentence in answer');
	})()`);
	assert.equal(await browser.evaluate("getSelection().toString()"), text);
}

for (const viewport of [DESKTOP, PHONE]) {
	// Design, Bottom: the selected passage joins the draft without sending. One Send produces exactly one quoted reply.
	test(`quote and send a selected sentence at ${viewport.width}px`, { timeout: 120_000 }, async (t) => {
		const { page, browser, address } = await trial(t, viewport);
		await page.open(address);
		const send = "[data-coding-session] [data-composer-send]";
		const own = '[data-transcript-user="own"]';
		await browser.type(editor, "What does the test assume?");
		await browser.click(send);
		await browser.wait(
			`document.querySelector('[data-transcript-answer="final"] [data-transcript-answer-foot]') && !document.querySelector('[data-composer-stop]')`,
		);
		await browser.type(editor, "Keep this draft.");
		await browser.evaluate(`document.activeElement.blur()`);
		const passage = "The test assumes a fixed offset from midnight.";
		await selectSentence(browser, passage);
		await browser.settled("[data-frame-quote]");
		await browser.screenshot(`previews/selection-${viewport.width}.png`);
		await browser.click("[data-frame-quote]");
		await browser.wait(`document.activeElement.matches('${editor}')`);
		await browser.screenshot(`previews/quote-${viewport.width}.png`);
		assert.equal(await browser.text(editor), `Keep this draft.\n> ${passage}\n\n`);
		assert.equal(await browser.evaluate(`document.querySelectorAll('${own}').length`), 1);
		await browser.wait(
			`document.querySelector('[data-composer] [data-providers-model-trigger]')?.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && document.querySelector('[data-composer] [data-figure="context"]')?.checkVisibility({ visibilityProperty: true, opacityProperty: true })`,
		);
		await browser.call("Input.insertText", { text: "Can we test sunrise?" });
		await browser.click(send);
		await browser.wait(`document.querySelector('[data-transcript]')?.innerText.includes('Checking sunrise.')`);
		assert.equal(await browser.evaluate(`document.querySelectorAll('${own}').length`), 2);
		assert.equal(await browser.text(`${own} [data-transcript-quoted]`), passage);
		assert.match(
			await browser.text(`${own}:has([data-transcript-quoted])`),
			/Keep this draft\.[\s\S]*Can we test sunrise\?/,
		);
	});
}

// Hiding Pinned must not remove the host's Pin command, which depends on the section remaining mounted.
test("hide Pinned without disabling Pin session", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, DESKTOP);
	await page.open(address);
	await browser.settled(editor);
	await browser.click("[data-title-bar] [data-account]");
	await browser.click('[data-me-section="interface"]');
	const toggle = 'section[aria-label="Left panel"][aria-busy="false"] [data-part="pi.coding.pinned-section"] input';
	await browser.click(toggle);
	await browser.wait(`document.querySelector('${toggle}:not(:checked)')`);
	await browser.click("[data-me-close]");
	await browser.wait(`!document.querySelector('[data-me="modal"]')`);
	await browser.click(editor);
	await browser.click(".frame-palette [data-command-menu-button]");
	await browser.type("[data-command-menu] input", "Pin session");
	await browser.settled('[data-command-row="Pin session"]');
	await browser.click('[data-command-row="Pin session"]');
	await browser.wait("!document.querySelector('[data-command-menu]')");
	await browser.click("[data-frame-reveal-pins]");
	await browser.settled("[data-coding-pinned-item]");
	assert.match(await browser.text("[data-coding-pinned-item]"), /Review schedule/);
});

/** The phone account starts beside Settings in the open rail, not in the title bar. */
async function phoneInterface(browser: Browser) {
	const foot = "[data-coding-drawer] [data-coding-rail-foot]";
	await browser.settled("[data-coding-drawer]");
	await browser.settled(`${foot} [data-coding-pi-settings]`);
	await browser.click(`${foot} [data-account]`);
	await browser.settled('[data-me="sheet"]');
	await browser.click('[data-me-section="interface"]');
	await browser.settled('[data-me-shown="interface"]');
}

/** Click only after the previous change was saved, and verify the confirmed state. */
async function toggleOpener(browser: Browser, side: "left" | "right", show: boolean) {
	const input = `input[type="checkbox"][data-frame-button="${side}"]:enabled:not([aria-disabled="true"])`;
	await browser.click(`${input}${show ? ":not(:checked)" : ":checked"}`);
	await browser.wait(`document.querySelector('${input}${show ? ":checked" : ":not(:checked)"}')`);
}

/** Close the preference page and its parent sheet before testing the transcript. */
async function closePhoneInterface(browser: Browser) {
	await browser.click("[data-me-back]");
	await browser.click("[data-me-close]");
	await browser.settled(editor);
}

/** A hidden button may still be mounted in Roam's title bar. */
function visible(browser: Browser, selector: string) {
	return browser.evaluate<boolean>(
		`[...document.querySelectorAll('${selector}')].some(e => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))`,
	);
}

// Phone design: hiding the left opener leaves the right usable. With both hidden, swipes open each drawer and Settings restores both.
// A selected answer blocks the same leftward drag that opens the session panel after the selection clears.
test("phone drawers stay reachable without their buttons", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, PHONE);
	const left = "[data-title-bar] [data-coding-rail-open]";
	const right = '[data-title-bar] button[aria-label="Open session panel"]';
	const close = '[aria-label="Close session panel"]';
	// Start outside the host's reserved system edges and drag across the middle of the conversation.
	const y = PHONE.height / 2;
	const start = 64;
	const end = PHONE.width - start;
	await page.open(address);
	await browser.settled(editor);
	await browser.settled(left);
	await browser.settled(right);
	assert.equal(await visible(browser, "[data-title-bar] [data-account]"), false);
	assert.equal(await visible(browser, "[data-frame-session-drawer]"), false);
	await browser.click(left);
	await phoneInterface(browser);
	await toggleOpener(browser, "left", false);
	await closePhoneInterface(browser);
	assert.equal(await visible(browser, left), false);
	await browser.settled(right);
	await browser.click('[data-coding-title="session"] a');
	await browser.settled('[data-me-shown="interface"]');
	assert.equal(await browser.evaluate(`document.querySelector('[data-frame-button="left"]').checked`), false);
	await closePhoneInterface(browser);
	await browser.swipe(start, y, end, y);
	await phoneInterface(browser);
	await toggleOpener(browser, "right", false);
	await closePhoneInterface(browser);
	await browser.size(DESKTOP);
	await page.open(address);
	await browser.settled("[data-title-bar] [data-account]");
	await browser.settled('[aria-label="Hide session panel"]');
	await browser.size(PHONE);
	await browser.settled('[data-title-bar] button[aria-label="Inbox, 0 waiting"]');
	await browser.wait(
		"document.querySelector('[data-coding-drawer-kept] [data-coding-rail-foot] [data-account]') !== null",
	);
	assert.equal(await visible(browser, "[data-title-bar] [data-account]"), false);
	await browser.type(editor, "When does the timer start?");
	await browser.click("[data-composer-send]");
	await browser.wait(
		"document.querySelector('[data-transcript-answer=final] [data-transcript-answer-foot]') && !document.querySelector('[data-composer-stop]')",
	);
	await browser.evaluate("document.activeElement.blur()");
	assert.equal(await visible(browser, left), false);
	assert.equal(await visible(browser, right), false);
	const passage = "The timer starts at dawn.";
	await selectSentence(browser, passage);
	await browser.screenshot("previews/selected-before-swipe.png");
	assert.equal(await browser.evaluate("getSelection().toString()"), passage, "selection settled before swipe");
	await browser.settled("[data-frame-quote]");
	const pageState = `({ index:navigation.currentEntry.index, modal:new URLSearchParams(location.search).get("modal"), overscroll:getComputedStyle(document.documentElement).overscrollBehaviorX })`;
	const before = await browser.evaluate(pageState);
	await browser.swipe(end, y, start, y);
	await browser.screenshot("previews/selected-after-swipe.png");
	assert.deepEqual(await browser.evaluate(pageState), before, "a selected passage stays in the same view");
	assert.equal(await browser.evaluate("getSelection().toString()"), passage, "selection after swipe");
	await browser.settled("[data-frame-quote]");
	assert.equal(await visible(browser, close), false);
	await browser.evaluate("getSelection().removeAllRanges()");
	await browser.screenshot("previews/phone-no-buttons.png");
	await browser.swipe(end, y, start, y);
	await browser.settled(`[role="dialog"]:has(${close})`);
	await browser.back();
	await browser.wait("document.querySelector('[data-frame-session-drawer]')?.hidden");
	assert.equal(await visible(browser, "[data-frame-session-drawer]"), false);
	await browser.settled(editor);
	await browser.swipe(start, y, end, y);
	await phoneInterface(browser);
	await toggleOpener(browser, "left", true);
	await toggleOpener(browser, "right", true);
	await closePhoneInterface(browser);
	await browser.settled(left);
	await browser.settled(right);
	assert.equal(await visible(browser, "[data-title-bar] [data-account]"), false);
});

// Phone design: a finished subagent and idle Share leave the composer for the right drawer. Desktop keeps both in place.
// Share must open the owner's access controls for this session, not the parent project.
test("phone session panel offers the session's subagents and Share", { timeout: 120_000 }, async (t) => {
	// The faux provider starts the same script in each fresh conversation. Let the child finish on answer one.
	const { page, browser, address, session } = await trial(t, DESKTOP, [
		"Ready for the garden.",
		callAnswer("codemode", {
			code: 'return await tools.pi__subagents__tools__spawn({name: "sprinkler", task: "Check the pump.", wait: true})',
		}),
		"Pump checked.",
	]);
	await page.open(address);
	const share = "[data-coding-here-share]";
	const summary = '[data-subagents-summary-state="resting"]';
	const dock = "[data-main-foot]";
	await browser.settled("[data-title-bar] [data-account]");
	await browser.settled(`${dock} ${share}`);
	await browser.type(editor, "Ready?");
	await browser.click("[data-composer-send]");
	await browser.wait(
		"document.querySelector('[data-transcript-answer=final]')?.textContent.includes('Ready for the garden.') && !document.querySelector('[data-composer-stop]')",
	);
	await browser.type(editor, "Ask sprinkler to check the pump.");
	await browser.click("[data-composer-send]");
	await browser.wait("document.querySelector('[data-transcript]')?.innerText.includes('Pump checked.')");
	await browser.settled(`${dock} ${summary}`);
	assert.match(await browser.text(`${dock} ${summary}`), /sprinkler/);
	await browser.size(PHONE);
	const panel = '[role="dialog"]:has([aria-label="Close session panel"])';
	await browser.settled('[aria-label="Open session panel"]');
	assert.equal(await visible(browser, `${dock} [data-subagents-bar]`), false);
	assert.equal(await visible(browser, `${dock} ${share}`), false);
	await browser.click('[aria-label="Open session panel"]');
	await browser.settled(panel);
	await browser.screenshot("previews/phone-people.png");
	await browser.click(`${panel} [data-frame-add]`);
	await browser.click('[data-frame-part="pi.files.pane"]');
	await browser.settled('[aria-label="Back to Chat"]');
	await browser.click('[aria-label="Open session panel"]');
	await browser.settled(panel);
	await browser.click(`${panel} ${summary}`);
	const row = '[data-subagents-list] [data-subagents-row="sprinkler"]';
	await browser.settled("[data-subagents-list]");
	await browser.settled(row);
	await browser.screenshot("previews/subagents.png");
	await browser.click(`${row} > button`);
	await browser.settled("[data-subagents-pane]");
	assert.equal(await visible(browser, panel), false);
	await browser.back();
	await browser.settled(editor);
	await browser.click('[aria-label="Open session panel"]');
	await browser.settled(panel);
	await browser.click(`${panel} ${share}`);
	await browser.settled(`[data-things-share-actions="${session}"] [data-things-add-people]`);
});

// A separate plugin appears through the host registry. A phone-only hide survives reload and resetting it restores inheritance.
test("an installed section follows phone preferences across reloads", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, DESKTOP);
	const dir = join(page.server.userRoot, "garden");
	await cp("test/fixture", dir, { recursive: true });
	await symlink(join(process.cwd(), "node_modules"), join(dir, "node_modules"), "junction");
	assert.equal((await page.server.apply(ctx)).stopped, undefined);
	await page.open(address);
	await browser.settled("[data-trial-apps]");
	const runtime = (await page.server.host.registry(ServerRuntime, ctx)).value;
	/** Flip the actual optional contribution without restarting the page. */
	async function switchFixture(on: boolean) {
		const change = await runtime.plugins.change(
			{ kind: "switch", request: { plugins: [ids.plugin("fixture.garden")], on } },
			ctx,
		);
		assert.equal(change.kind, "delivered");
	}
	await switchFixture(false);
	await browser.wait("!document.querySelector('[data-trial-apps]')");
	await switchFixture(true);
	await browser.settled("[data-trial-apps]");
	await browser.click("[data-title-bar] [data-account]");
	await browser.click('[data-me-section="interface"]');
	const phone = "button[aria-pressed]";
	const label = 'section[aria-label="Left panel"][aria-busy="false"] [data-part="fixture.garden.apps"]';
	await browser.settled(`${label} input`);
	await browser.evaluate(
		`[...document.querySelectorAll('${phone}')].find(button => button.textContent === 'Phone').focus()`,
	);
	await browser.enter();
	await browser.wait(
		`[...document.querySelectorAll('${phone}')].some(b=>b.textContent==='Phone' && b.ariaPressed==='true')`,
	);
	await browser.click(`${label} input`);
	await browser.wait(`document.querySelector('${label} input:not(:checked)')`);
	await browser.screenshot("previews/settings.png");
	await page.open(address);
	await browser.settled("[data-trial-apps]");
	await browser.size(PHONE);
	await browser.click("[data-coding-rail-open]");
	await browser.settled("[data-frame-project-picker]");
	assert.equal(await browser.evaluate("document.querySelector('[data-trial-apps]')===null"), true);
	await page.open(address);
	await browser.click("[data-coding-rail-open]");
	await phoneInterface(browser);
	const reset = `${label} [aria-label="Reset fixture.garden.apps visibility"]`;
	await browser.wait(
		`document.querySelector('${reset}') && !document.getAnimations().some(a=>a.playState==='running' && a.effect?.getTiming().iterations!==Infinity)`,
	);
	await browser.evaluate(`document.querySelector('${reset}').scrollIntoView({block:'center'})`);
	await browser.settled(reset);
	await browser.screenshot("previews/phone-settings.png");
	await browser.click(reset);
	await browser.screenshot("previews/reset.png");
	await browser.wait(`document.querySelector('${label} input:checked')`);
	await page.open(address);
	await browser.click("[data-coding-rail-open]");
	await browser.settled("[data-trial-apps]");
	assert.equal(await browser.text("[data-trial-apps]"), "Applications");
	await browser.settled("[data-coding-drawer]");
	const palette = await browser.box(".frame-palette [data-command-menu-button]");
	assert.ok(palette.x >= 0 && palette.x + palette.width <= PHONE.width, "the entire command button must be on screen");
	await browser.screenshot("previews/left.png");
});

// Repeated selections from one answer preserve both passages and the intervening question without auto-submission.
test("two selections stay separate in one phone draft", { timeout: 120_000 }, async (t) => {
	const { page, browser, address } = await trial(t, PHONE);
	await page.open(address);
	await browser.type(editor, "Explain the timer.");
	await browser.click("[data-composer-send]");
	await browser.wait(
		"document.querySelector('[data-transcript-answer=final] [data-transcript-answer-foot]') && !document.querySelector('[data-composer-stop]')",
	);
	await browser.evaluate("document.activeElement.blur()");
	const first = "The timer starts at dawn.";
	const second = "a fixed offset from midnight.";
	await selectSentence(browser, first);
	await browser.click("[data-frame-quote]");
	await browser.wait(`document.activeElement.matches('${editor}')`);
	await browser.call("Input.insertText", { text: "Which time zone?" });
	await browser.evaluate("document.activeElement.blur()");
	await selectSentence(browser, second);
	await browser.click("[data-frame-quote]");
	await browser.wait(`document.activeElement.matches('${editor}')`);
	assert.equal(await browser.text(editor), `> ${first}\n\nWhich time zone?\n> ${second}\n\n`);
	assert.equal(await browser.evaluate("document.querySelectorAll('[data-transcript-user=own]').length"), 1);
	await browser.screenshot("previews/two-passages.png");
});
