![A finished DSH turn raises a desktop notification and DSH can auto-continue after a failed request](preview.svg)

## What it does

`dsh-task-notifier` is a DeepSeek Harness (DSH) Host plugin. It reads the durable session event feed and turns a turn's outcome into an operating-system notification: completed, failed, blocked, output limit reached, interrupted or cancelled. It also alerts when DSH waits for you — a pending approval, an `ask_user_question` prompt or a plan review — with repeating reminders and an alert sound, and it can submit an automatic “继续” prompt when a network/model-request failure ended the turn after the retry budget was exhausted.

Notifications use the native Windows toast (branded with the DSH icon and AUMID), macOS Notification Center or Linux `notify-send`; a `log` channel and a `none` channel are available for debugging and CI. The debug log is a JSONL file under `~/.dsh/task-notifier/`.

Clicking a notification opens `clickUrl` (default `dsh://open`, which focuses DSH Desktop). Windows uses WinRT toast protocol activation and also exposes an “Open DSH” action button; its tray-balloon fallback stays alive long enough to handle `BalloonTipClicked`. macOS prefers `terminal-notifier -open` (install with `brew install terminal-notifier`) and falls back to a non-clickable `osascript` notification when the helper is absent or fails at runtime. Linux uses `notify-send -A default=…` on libnotify 0.8+, or the bundled GJS helper (`lib/linux-notify-gjs.js`, available on GNOME) that sends Notify and listens for `ActionInvoked` on the same D-Bus connection on older libnotify, then opens the target with `xdg-open`/`gio open`. Only `dsh:`, `http:` and `https:` targets are accepted; in Web-only deployments set `clickUrl` to the DSH Web URL.

## Configuration

Settings are edited in the plugin settings page (open **Plugins** → the **DSH Task Notifier ›** component row). `showInSettings` defaults to `true`, so the page also appears in the DSH **Settings** dialog navigation until the switch is cleared; the plugin-page entry is unaffected. Saves are persisted through DSH 0.3's official settings chain: the page reads the volatile config form of the `task-notifier` Host entry and saves with atomic field mutations, which `ConfigEditor` writes into the active profile's plugin config and the loader applies without a remount. Section cards use DSH General Settings' 0.5px settings-card stroke and fill, 20px radius and 16px padding, with 0.5px solid row separators. Fields with an explanation show a focusable ⓘ button after the label; hovering, focusing or pressing it reveals the hint in a viewport-clamped fixed bubble instead of a persistent line under the control, and the same text stays linked through `aria-describedby`.

Every field can also be written in the profile patch under `- id: task-notifier`; the full default table lives in the repository README. Highlights:

- `enabled` (default `true`) is a master switch: off keeps the plugin mounted but stops notifications and auto-continue.
- `showInSettings` (default `true`) controls whether the plugin appears in the DSH Settings dialog navigation; it never removes the plugin-page entry.
- `autoContinue.enabled` (default `true`), `autoContinue.requireRetryExhausted` (default `true`) and `autoContinue.retryableCodes` (default: the six codes DSH 0.3 retries by default) control failure recovery.
- `locale` accepts `zh`, `en` or `auto`; `auto` follows the host environment and stays `auto` when saved.
- `clickUrl` (default `dsh://open`) is the URL opened by a notification click on all three platforms; `false` disables the action. It is volatile, so settings-page edits apply to the next notification without a remount.
- Pending approval/question reminders re-read the live configuration when the timer fires: turning off `notifyOnApproval`, `notifyOnQuestion`, sub-agent visibility or the master `enabled` switch cancels an already scheduled reminder instead of raising a stale OS notification.
- `channel`, `windowsAppId`, `windowsAppName` and `logFile` are mount-time options: they are profile-patch keys, and changing one remounts the plugin.

The pre-0.13 settings file `~/.dsh/task-notifier/user-settings.json` is migrated into the profile config once on the first mount and renamed to `user-settings.json.migrated`; it is never read at runtime again.

## Limits

- Notification delivery is best-effort and asynchronous; a very short headless task may only reach the debug log.
- Windows toasts depend on PowerShell 5.1 and the system notification settings; Focus Assist/Do Not Disturb can mute banners and sounds.
- Action-needed notifications (approval/question) contain no approve/deny/answer controls; answering still happens in DSH.
- Click-to-open depends on the platform helper: macOS needs `terminal-notifier` (otherwise notifications are not clickable), and Linux needs `notify-send` 0.8+ or the GJS fallback (GNOME installations) with a notification daemon that supports `actions`; other combinations degrade to a plain notification. Without DSH Desktop, `dsh://open` has no protocol handler; configure an `http(s)` URL instead.
- Auto-continue targets transient network/model-request failures only (`AUTH`, `QUOTA`, non-network `UNKNOWN` and user cancellation never continue) and its attempt budget is kept in memory, so a process restart resets it.
