# Pi Roam Frame

A configurable interface for Pi Roam's Coding app on desktop and phone.
Keep the conversation in the center. Use the left side to change where
you work, the right to inspect the current session, and the top row for
requests waiting in your Inbox.

## Try an isolated instance

This branch targets **Pi Roam 1.12.0**. It is a preview. Use a temporary
Pi with a disposable project. Its storage and plugin sources are separate;
it still runs as your operating system user. Install only code you trust.

With `pi-roam` on your path, run the following in a new shell. Keep the
directory and source variables for cleanup. Don't share the owner link.

```sh
trial=$(mktemp -d) || exit 1
source=git:github.com/antonio/pi-roam-frame@9e0708ed18c8310098aa5fc2ee507b632647e9c2
pi-roam --dir "$trial/pi" start --host 127.0.0.1 --port 0
pi-roam --dir "$trial/pi" plugin install "$source"
pi-roam --dir "$trial/pi" plugin list
```

Confirm installation when prompted. The pinned revision is the runtime
tested for this preview. Look for `antonio.sidebar` in the loaded plugins.
Open the temporary Pi's owner link on the same computer, choose Coding,
and create a scratch project and session. Use your own model provider
only if you want to try sending a real message. Loopback is local to this
computer. Testing on a physical phone requires a separately secured HTTPS
address for the trial instance. Do not expose an owner link publicly.

## Using Frame

- **Left:** choose a project to filter Work without leaving the current
  conversation. Use the plus beside Work to start a session there.
  **Command palette** opens Roam's scoped commands and search. Try
  **Rename session** with permission. The default shortcut is Cmd+K
  on macOS or Ctrl+K on other desktop platforms.
- **Right:** see the full title, model, reasoning, context, session cost,
  outline and open views. Search prompts and replies. Select **Add view**
  for available tools and documents. On a phone use **Back to Chat** to
  return without losing a draft. Desktop panels collapse independently.
- **Top:** the Inbox counts requests you can answer. A question mark
  means a count is unavailable. Open the Inbox for the authoritative list.
- **Bottom:** focus the phone field to expand it. Select text in a finished
  reply and choose **Quote** to append it to the draft. This quotes displayed
  text, not hidden link URLs. Dismissing the keyboard does not send anything.
  Check typing, dictation and selection on a real device. Browser and
  keyboard toolbars belong to the host application.
- **Personalize:** open your account menu and choose **Interface**. Reorder
  sections using drag or the arrow buttons. Phone inherits Shared until
  overridden; reset an order or individual visibility to inherit it again.
  Visibility controls do not turn plugins off. The command palette, Work,
  Projects and open views remain accessible. Pinned folds when hidden so
  the host's Pin and Unpin commands keep working.

### Phone drawers

Swipe right across the conversation for workspaces. Swipe left for session
tools, including Subagents and Share. Start inside the page, away from the
system gesture edges. The drawers leave selections, text fields and
horizontal scrolling alone.

Both buttons start visible. Open the left drawer, tap your avatar beside
Settings, then choose **Interface → Phone** to hide either session header
button. If a button is hidden, tap the session title to reach the same
controls without a swipe. Desktop controls stay in their usual positions.

## Compatibility and rollback

Frame uses the existing sidebar identity to preserve its preference keys.
Keep the same account and browser storage for an upgrade. Colors and new
session placement are personal preferences; the session order within a
workspace is device-local. Back up important work first. Do not install two
sources with the same identity. Record the original source and revision,
remove that source before installing Frame, and reverse these steps to roll
back. Turning off a duplicate alone does not remove its identity.

Check for another plugin replacing the same Coding sidebar, title bar,
session strip, transcript dock or composer footer. Only one replacement
wins for each token. Disable the other replacement before testing.
Plugins that contribute ordinary sidebar sections or session views can
stay enabled. A plugin must contribute a section for it to appear; Frame
does not ship a calendar or pull request client.

On desktop the session panel is attached to Chat. If you manually move a
view into Chat's own tab group and select it, choose Chat again to restore
the panel. Separate split groups keep Chat visible. Some views can lose
their scroll position when the host unloads them. Test these behaviors
before moving an existing workspace.

To end the temporary trial, close its tabs, remove the source and stop
only the temporary instance. Removal leaves saved preferences intact.

```sh
pi-roam --dir "$trial/pi" plugin remove "$source"
pi-roam --dir "$trial/pi" stop
```

See [the interface design](docs/design.md) for the interaction model.
