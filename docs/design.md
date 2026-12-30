# Pi Roam Frame: desktop and phone interaction design

Frame keeps the conversation readable while making controls discoverable.
The left side answers **where**; the right side answers **what**. The top
shows what needs **attention**, and the bottom is for **interaction**.
The content gets the space in between.

This proposal targets Pi Roam's Coding app. It uses public interfaces in
[Roam 1.12.0][host] as a reference. The layouts below are examples, not
screenshots of a working plugin. Older versions need separate verification.

## Read, find, reply

Suppose you're reading a review in the Garden project. You want to quote a
sentence about a failing test, check the patch, and ask a question without
losing your place. All three actions belong to the same session.

```text
Desktop
┌──────────────────────────────────────────────────────────────────────┐
│ ◧  Review the watering schedule                         Inbox 2    ◨ │
├───────────────────┬───────────────────────────────┬──────────────────┤
│ Command palette   │                               │ Garden           │
│                   │ The timer starts at dawn.     │ Review the       │
│ Garden          ▾ │ The test assumes a fixed      │ watering schedule│
│ Work            + │ offset from midnight.         │                  │
│ • Review schedule │                               │ Model · Context  │
│   Plan planting   │                               │ Search · Outline │
│                   │                               │                  │
│ Applications      │                               │ Open views     + │
│   Calendar        │                               │ • Chat           │
│                   │                               │   Changes        │
│ Settings          │ Message Pi…                   │   Files          │
└───────────────────┴───────────────────────────────┴──────────────────┘

Phone: reading                     Phone: editing
┌─────────────────────────────┐    ┌─────────────────────────────┐
│ ◧  Review schedule   📥 2  ◨ │    │ ◧  Review schedule   📥 2  ◨ │
│                             │    │                             │
│ The timer starts at dawn.   │    │ The timer starts at dawn.   │
│ The test assumes a fixed    │    │ The test assumes a fixed    │
│ offset from midnight.       │    │ offset from midnight.       │
│                             │    │ ┌─────────────────────────┐ │
│                             │    │ │ > The test assumes…     │ │
│                             │    │ │ Can we test sunrise?    │ │
│                             │    │ │ +  Model ▾   38%    [↑] │ │
│ ┌─────────────────────────┐ │    │ └─────────────────────────┘ │
│ │ Message Pi…             │ │    │       System keyboard       │
│ └─────────────────────────┘ │    │                             │
└─────────────────────────────┘    └─────────────────────────────┘
```

The desktop panels collapse independently. Closing one never closes a
document. On a phone, one drawer opens at a time, over the current view.
The two labeled panel buttons remain reachable without swiping. Back
dismisses the drawer first and returns focus to its trigger. Taps, long
presses and double taps in the transcript keep their ordinary meanings.
No new gesture competes with the system's history or selection gestures.

### Left: destinations

Keep **Command palette** visible above the project selector. Open the
host's root command menu in the current scope. Don't build a second list
or hard-code the shortcut. With permission, choose **Rename session** and
confirm the title updates in both places. Without permission, the host
must not offer that action. Closing the drawer to launch the palette must
not dismiss the palette or lose the target session.

Changing the selected project filters Work without switching the open
conversation. New session uses the selected workspace. Keep pins, search,
archive, nested workspaces, placement, session ordering and color choices.
A plugin can add an Applications or Pull requests section. Show only
contributions that exist. Put Settings at the foot. Server management,
pairing and recovery belong in the host's settings, outside the chat.

### Right: the current session

Show the full workspace and session names, then the active model, reasoning
level, context used, and session cost. Distinguish conversation context
from session spending, which includes subagents. Use an unknown value,
not zero, when usage hasn't loaded.

Group search, outline and previous/next prompt navigation together. Opening
the outline and dismissing it leaves the reading position intact. A jump
is explicit. Don't install a second header for conversation navigation.

List Chat and open views. Offer eligible unopened views under **Add view**.
On phones a view uses the whole content area; **Back to Chat** restores
the existing chat in one action. No permanent tab strip. On desktop keep
splits, resize handles and focus. A focused pane is not the only visible
pane. Return to the original arrangement after resizing across the phone
breakpoint. Use host view retention rules; check each view before promising
that it keeps scroll state.

### Top: attention

Use one compact title row. The right panel provides the unabridged title.
Show the Inbox for pending requests the person can answer. Tapping it
opens Roam's Inbox. Don't count ordinary replies or infer a count from a
translated label. Keep an entry point when the badge is empty and
distinguish unavailable data from zero. Recheck after permissions change,
a request expires, a provider unloads or the page reconnects.

### Bottom: reply

Keep a one-line field, not a floating pencil. Focus expands the field
upwards. Keep the attachment action, model selector, context percentage
and filled Send button in one row when space permits. At large text sizes
allow wrapping rather than clipping controls. Show details on demand.
While the agent is active, preserve Stop and the host's send choices.
A pending send, unread content or context warning must remain perceptible
when relevant, without a permanent second toolbar.

Selecting a passage from a finished answer offers **Quote** beside the
field. For example, select “The test assumes a fixed offset from midnight.”
Quote inserts only that sentence as quoted text followed by a fresh
paragraph. It focuses the editor during the tap, never sends, and leaves
earlier draft content and attachments in place. A second quote coexists
with the first. Clear the offer if the selection is lost or the session
changes. Never transfer text between sessions or hijack Copy.

Blurring or dismissing the keyboard collapses the field without sending.
Preserve unsent text and show a draft preview. Tapping Send submits the
current composition once. A failed submission must remain recoverable.
The native application's toolbars and the iOS keyboard accessory are
outside the web plugin's control; test them separately on a device.

## Contribution and preference model

Use [Roam's extension points][ui] rather than a second plugin manager.

- Left: render the supplied `CodingRailSections` with their original model.
  Keep header and body slots distinct. In 1.12 Archive is a separate
  contribution; don't also recreate it inside Places.
- Right: read `useSessionTabs()` inside the area. Draw open views from
  `views`, call `show` to focus, and use the host's offered `entries` and
  unopened things for Add. Don't manufacture an Open action for a tool
  that requires an argument.
- Both: let the owner supply the content and permissions. Persist stable
  contribution IDs, never translated names, indexes, or transient pane IDs.
  Keep recovery controls, active views and the palette reachable.
- Commands: use [the existing command menu][commands]. A hidden sidebar
  section doesn't revoke its commands. Disabling a plugin is a different,
  system-wide operation governed by Roam.

In **Settings → Interface**, reorder or hide supported sections. Store
shared order and visibility in personal [preferences][preferences]. A phone
inherits them until it has an explicit override for a setting. Reset removes
that override, so the next shared edit is visible on the phone again. Keep
device-local session order separate from cross-device section order.

For example, hide Calendar on the phone and move Work above Applications
on desktop. The phone keeps Calendar hidden but inherits the new order.
If Calendar is uninstalled, omit its row; retain its stored choice for
reinstallation. New IDs follow the host's default order after known items.
When a save fails, show the error and restore the last confirmed state.
Never write a default while preferences or local page slots are loading.

## Compatibility decisions to prove

1. **Desktop placement.** The [session area][area] provides a common
   model, but the desktop grid has no dedicated right-panel slot. Prove a
   single independently collapsible panel with two split groups and a
   focused terminal. Reject any placement that duplicates it per group or
   drops the host's drag, focus or resize behavior. The [phone drawer
   example][drawer] is evidence for phones only.
2. **Selection and editing.** Preserve the host editor. Its [contract][editor]
   accepts a text quote, but an answer footer can invoke only the whole-answer
   callback. A composer control can insert and focus; it does not receive
   the native quote handle. Prove the selection belongs to the active
   conversation and verify the resulting message including code and links.
   Prove the model and usage remain visible while the keyboard is open.
3. **Interoperability.** A second replacement of the same component does
   not wrap the first. Check for overlapping rail and title replacements
   before cutover. Prefer named contributions and one owner for each
   replacement. Verify isolated startup, disabling optional providers and
   rollback. Never make installation depend on an unpublished plugin.
4. **Identity.** Keeping the previous plugin identity and versioned keys
   permits a source replacement without renaming stored settings. A new
   identity needs a tested migration. Do not load duplicate sources.
   Compare colors, placement and local order before and after two upgrades,
   an interrupted write, and a rollback on disposable data.

Treat a missing host capability as a design decision to review before
adding any parallel infrastructure. Keep plugin APIs public and test each
supported version. A browser run that skipped the component tests is not
a pass. Exercise both layouts with real [Chromium component tests][tests],
then verify text selection, dictation, focus and keyboard dismissal on
an iPhone. No public test fixture needs a real account or personal data.

[host]: https://github.com/earendil-works/pi/tree/v1.12.0/apps/roam
[ui]: https://github.com/earendil-works/pi/blob/v1.12.0/apps/roam/docs/ui-extension-points.md
[area]: https://github.com/earendil-works/pi/blob/v1.12.0/apps/roam/plugins/coding/session-area.tsx#L146-L191
[drawer]: https://github.com/earendil-works/pi/blob/v1.12.0/apps/roam/docs/ui-extension-points.md#L272-L310
[commands]: https://github.com/earendil-works/pi/blob/v1.12.0/apps/roam/plugins/commands/README.md
[editor]: https://github.com/earendil-works/pi/blob/v1.12.0/apps/roam/plugins/transcript/contract.web.ts
[preferences]: https://github.com/earendil-works/pi/blob/v1.12.0/apps/roam/plugins/preferences/README.md
[tests]: https://github.com/earendil-works/pi/blob/v1.12.0/apps/roam/docs/testing.md#L298-L313
