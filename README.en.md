# DSH Task Notifier (dsh-task-notifier)

[![npm](https://img.shields.io/npm/v/@lizhijie429/dsh-task-notifier.svg)](https://www.npmjs.com/package/@lizhijie429/dsh-task-notifier)
[![release](https://img.shields.io/github/v/tag/lizhijie429/dsh-task-notifier?label=release&logo=github)](https://github.com/lizhijie429/dsh-task-notifier/releases)
[![CI](https://github.com/lizhijie429/dsh-task-notifier/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/lizhijie429/dsh-task-notifier/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@lizhijie429/dsh-task-notifier.svg)](https://github.com/lizhijie429/dsh-task-notifier/blob/main/LICENSE)

> English | [中文](README.md)

> ⚠️ **Package name**: always use the fully qualified `@lizhijie429/dsh-task-notifier`. The unscoped `dsh-task-notifier` on npm is a different package by another author (similar purpose, not this plugin).

[Landing page (GitHub Pages)](https://lizhijie429.github.io/dsh-task-notifier/) · [Plugin market index](https://lizhijie429.github.io/dsh-task-notifier/index.json) · [All plugins index](https://lizhijie429.github.io/dsh-plugins/index.json)

## Introduction

`dsh-task-notifier` is a DeepSeek Harness (DSH) Host plugin. It subscribes to **durable session events** and sends operating-system notifications when a task finishes, fails, or waits for your approval or an answer; when a network/model-request failure interrupts a task, it can also submit an automatic “继续” prompt so long tasks do not need constant attention.

**Core capabilities**

- **Task status notifications**: completed, failed, cancelled, blocked, output limit reached, interrupted;
- **Action-needed alerts**: pending DSH approvals, `ask_user_question`, and plan-mode `exit_plan_mode` reviews;
- **No missed work**: unanswered approvals/questions repeat every `reminderMs` (default 1 minute, at most 5 reminders) with an alert sound and stop once handled;
- **Master switch**: one toggle at the top of the settings page stops notifications and auto-continue (`enabled: false`) while the plugin stays mounted;
- **Click to return to DSH**: notifications on all three platforms open `clickUrl` (default `dsh://open`); Windows toasts also expose an “Open DSH” action button, while macOS click support needs `terminal-notifier`;
- **Auto-continue**: after transient network/model-request failures, submit “继续” on the agent idle edge (budget, cooldown, provider retry delay are configurable);
- **Readability**: short session labels in titles, Chinese/English copy, phase-specific icons;
- **Privacy and safety**: `privacyMode` hides lock-screen details; notification helpers receive only a minimal environment; the debug log keeps the full copy for troubleshooting;
- **Zero dependencies, multi-platform**: Node built-ins only; Windows / macOS / Linux / log-only channels.

**How it works**

- Reads only existing session events: `turn/start`, `step/start`, `llm/retry`, `session/title`, `turn/end`, `approval/*`, `tool/call`, `tool/result`, `tool/ptc-dispatch*`;
- Appends no custom session events, never rewrites the session log, and changes nothing outside OS notifications;
- Automatic messages use the plugin's own producer kind (`task-notifier`), compatible with persisted format v4.

**Compatibility and verification**

- Requires DSH `^0.3.0-rc.5` (verified on `0.3.0-rc.5`; the rc.4→rc.5 source diff leaves every consumed surface unchanged, and the earlier `rc.1 → rc.4` review still covers: `session/event`, `agent/status`, `session/disposed`, `loader/volatile-update`, `ctx.agents`, `ctx.configForms` (`get`/`whileServed`), `configEditor.edit`, all seven `turn/end` reasons, `approval/*`, `llm/retry`, `SessionHeader.origin`/`delegationDepth`, `agent.followup()`/`agent.inbox`, and the `settings.section`/`plugins.row.config` client slots); the plugin itself needs only Node.js `>=24.9`, while the effective runtime is DSH's host (DSH requires 24.22.3+ since 0.2.3);
- 233 unit tests (232 pass + the POSIX file-permission case is skipped on Windows); CI covers Ubuntu / Windows / macOS;
- `npm test` and `npm run market:index` exist only in a repository checkout: `test/`, `scripts/` and the market index/landing page are not published in the npm package (the installed package ships no test scripts, the supplementary docs `docs/DETAIL*.md` and their preview image);
- The published payload is verified with `npm pack`: currently 36 files ≈250 KB packed (≈526 KB unpacked) with zero runtime dependencies; every runtime resource (`assets/`, `locale/`, `vendor/`, `lib/win-toast.ps1`, `lib/open-target.mjs`, `lib/linux-notify-gjs.js`) plus the supplementary docs (`docs/DETAIL*.md`, `docs/preview.svg`) is included, while `state/`, `test/`, `scripts/`, `tmp/`, the market index JSON and the landing page are excluded; `npm publish` runs `npm test` first through `prepublishOnly`;
- **Graphical settings page**: a bundle installation always opens it from the plugin row's **Configure** button (`plugins.row.config` matches a row as `<package>#<row id>`). The DSH Settings dialog entry is controlled by `showInSettings` (default `true`); when on, **Settings → DSH Task Notifier** shows the same page. It is a React component registered in `settings.section` (no iframe) that reads/writes this Host entry through `ctx.configForms.get('task-notifier')`: a hero with an “Applies live” badge and the master switch, five grouped cards in a single column (styled with General Settings' 0.5px settings-card stroke and fill, 20px radius, 16px padding and 0.5px solid row separators), label-left/control-right field rows (content-sized selects use the shared DSH Menu primitive for General Settings-style rounded popups, selected checks and keyboard navigation, and align to the same right edge as text inputs and checkboxes; fields with an explanation use a focusable ⓘ button whose `position: fixed` bubble is clamped to the viewport, flips below when there is no room above and closes on scroll), and a bottom “Save and apply” card with Save / Discard changes / Restore defaults and the unsaved counter. Saving submits one `mutate` with `set` operations for the changed fields, writes the plugin's config in the active profile (DSH `ConfigEditor`) and applies live; channel/Windows identity/log path are mount-time options and are not form fields. On first mount 0.13.0 migrates the old `~/.dsh/task-notifier/user-settings.json` into the profile config once and renames it to `.migrated`.
- Listed on dsh.so (install verification L5), dshplugin.store and awesome-dsh-plugin; the unified index for all four plugins of this author is <https://lizhijie429.github.io/dsh-plugins/index.json> — add it once under Plugins → Discover → Add index source to see all four.

## Installation

> **The npm package is the only supported source.** The package ships its own `dsh.bundle.patch`, which declares the default config and the `task-notifier` row, so no profile patch is needed. Do **not** `insert` an absolute plugin path into `cordis.patch.yml`: it ties the plugin to a local directory and, once the npm bundle is installed too, leaves an old row with the same id that shadows the bundle's row — every update then fails at the enable step (see “Migrating from the old manual install” below).

### Install and update (desktop / web / headless)

- **Desktop app**: **Plugins → Add plugin**, enter `@lizhijie429/dsh-task-notifier` (or install it from the plugin market). Use the row's **Update** button for later versions.
- **Web / headless / custom profiles**:

  ```powershell
  dsh plugin --profile web add "@lizhijie429/dsh-task-notifier"
  ```

  Update the same way with an explicit version, or use the plugin page.

- After installation, code and defaults come from the package: `index.mjs`, `lib/`, the `Config` defaults, and the `id: task-notifier` row declared in `cordis.patch.yml`.
- **Settings** live in the active profile's plugin config (maintained by DSH `ConfigEditor`, the same layer as the profile patch); the **debug log** lives in `~/.dsh/task-notifier/` (or `$DSH_HOME/task-notifier` when that is set), outside the package, so installing or updating the package never resets it.

### Settings entry

- **Plugin page (always available)**: open **Plugins** → the installed bundle → click **DSH Task Notifier ›** under its components. This page edits the same Host configuration and applies changes live.
- **DSH Settings dialog entry** (`showInSettings`, default `true`): tick **Show entry in DSH Settings dialog** on the plugin page and save to add **DSH Task Notifier** to the Settings dialog navigation; clear it and save to remove the entry. The plugin page remains available either way.

### Overriding configuration

To change a default, target the existing row by id in the profile's own patch (**never add another `insert` row**):

```yaml
- id: task-notifier
  config:
    notifyOnStart: false
    reminderMs: 120000
```

`config` replaces the row's defaults wholesale; omitted keys fall back to the plugin defaults. The desktop profile patch is `%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml`. The plugin page / Settings page is usually easier: it saves the same row's `config` through DSH `ConfigEditor`, so both paths edit one document.

### Migrating from the old manual install (read this if an update fails)

Versions up to 0.10.0 recommended mounting the plugin directory by **absolute path** in the `desktop` profile. If that was done and an npm bundle was installed later, the profile patch still contains an old `insert` row (`id: task-notifier`, `name: 'C:\...\index.mjs'`):

- the row composes after the bundle layer, so it overrides the bundle row's module name with the local path;
- once that directory is moved or deleted, or an update replaces the package directory, the file no longer exists;
- the update flow fails when it tries to enable the row → “0.10.0 failed to install, reinstalling 0.9.0 also failed”, and the rollback fails the same way.

Fix:

1. Open `%USERPROFILE%\.dsh\profiles\desktop\cordis.patch.yml` and delete the whole absolute-path `- insert:` block (keep the configuration by converting it to the `- id: task-notifier` override shown above);
2. reload the profile (the desktop app reloads patches live; restart DSH if it does not apply);
3. press **Update** again; uninstalling and reinstalling from npm also works.

Self-check: the row's module name must be `@lizhijie429/dsh-task-notifier`; if it shows `file:///...`, a stale row is still there.

Old settings migrate in two different ways. `~/.dsh/task-notifier/user-settings.json` (the 0.10.1–0.12 graphical settings) is migrated **automatically** into the profile config on the first 0.13.0 mount and renamed to `user-settings.json.migrated`. `<plugin dir>/state/user-settings.json` (0.10.0 and earlier) is not migrated automatically (an npm update usually clears the package directory first); merge it into the profile patch or `~/.dsh/task-notifier/user-settings.json` before restarting.

### Temporary verification (development only, no profile changes)

```powershell
$pluginDir = 'D:\src\dsh-task-notifier'   # repository checkout; debug only
$patch = @"
- insert:
    - id: task-notifier
      name: '$pluginDir\index.mjs'
      config:
        channel: log
        logFile: '$pluginDir\logs\e2e.log'
"@
Set-Content -Path "$env:TEMP\task-notifier.patch.yml" -Value $patch -Encoding UTF8
dsh headless --patch "$env:TEMP\task-notifier.patch.yml" "Reply OK only; do not call tools."
```

> Only for a one-off `--patch` debug run; **never** write this into a profile's `cordis.patch.yml`. Production installs come from npm only.

### Upgrade and uninstall

- **Upgrade**: the plugin page's **Update**, or `dsh plugin --profile <p> add "@lizhijie429/dsh-task-notifier@<version>"`;
- **Uninstall**: the plugin page or `dsh plugin --profile <p> remove @lizhijie429/dsh-task-notifier`; also remove any `- id: task-notifier` override you added to the profile patch;
- **State directory**: `~/.dsh/task-notifier/` (debug log plus the migrated `.migrated` backup) survives uninstall; delete it manually if unwanted. Settings live in the profile config — remove the row's override when uninstalling. The Windows `DSH.TaskNotifier` AUMID registration is also left behind and can be removed manually.

## Notification scenarios

### Task lifecycle

One notification per `turn` terminal state (multi-step tool calls do not spam):

| `turn/end` reason | Notification title | Default |
| --- | --- | --- |
| `completed` | ✅ Task completed (duration, steps, optional preview) | ✅ |
| `error` | ❌ Task failed (failure code/message, continuation outcome) | ✅ |
| `blocked` | ⛔ Task blocked | ✅ |
| `max-tokens` | ⚠️ Output limit reached | ✅ |
| `interrupted` | ⚠️ Task interrupted | ✅ |
| `aborted` | ⏹️ Task cancelled (optional cause) | Off (`notifyOnAbort`) |
| Unknown kind (e.g. `forked`) | No notification | — |

`notifyOnStart` can announce turn start; `notifyOnStep` can report every step (both off by default to avoid noise).

### Pending approvals (your authorization is required)

- Subscribes to durable `approval/asked` and notifies only if it is still pending after `approvalGraceMs` (default 1 s), so `policy: never` automatic rejection, automatic grants and cancellations stay silent;
- Body: session, tool name, approval reason (hidden by `privacyMode`); title `🔐 Approval needed`;
- `approval/decided` clears the alert immediately; unanswered alerts repeat per `reminderMs`;
- The toast is a reminder only; **approve/deny happens in the DSH approval panel**.

### User questions and plan reviews (action needed)

- Recognizes `ask_user_question` (native `tool/call` and PTC `tool/ptc-dispatch-start`) and plan mode's `exit_plan_mode`;
- Silent when answered within `questionGraceMs` (default 1 s); otherwise notifies with title `❓ Action needed`, the kind, question count and first question/plan heading;
- A timed question that returns `pending` after its foreground wait (still answerable) adds one “still answerable after the timeout” alert; each question alerts at most once (excluding reminders);
- Answering still happens in the DSH session; the notification has no answer controls.

### Auto-continue (failure recovery)

- Trigger: `turn/end` with `error` whose code is a network/model-request code (default `retryableCodes` = the six codes DSH 0.3's built-in retry policy retries by default: `EMPTY_RESPONSE`, `INVALID_TOOL_ARGUMENTS`, `RATE_LIMIT`, `SERVER`, `TIMEOUT`, `TRANSPORT`), a transient `HTTP_429`/`HTTP_5xx` status, or `UNKNOWN` with a network-shaped message;
- DSH 0.3.0 itself offers a manual continue button for `RATE_LIMIT`/`SERVER`/`TIMEOUT`/`TRANSPORT`/`EMPTY_RESPONSE`/`STREAM_CLOSED`/`INVALID_TOOL_ARGUMENTS`; this plugin is the automatic counterpart, and the two do not conflict (a manual retry does not suppress automatic continuation, and automatic continuation does not steal a manual action);
- Default `requireRetryExhausted: true` continues only after the model-request retry budget is exhausted; `false` continues transient failures immediately (0.13.0 changed the default from `false` to `true`);
- Since 0.13.0 `MALFORMED_RESPONSE`, `STREAM_CLOSED` and `PI_AI_ERROR` are no longer continued by default (they are not part of DSH 0.3's built-in retry budget); add them to `autoContinue.retryableCodes` if you want them back;
- The prompt is admitted on the `agent/status` `idle` edge via `agent.followup()`, deferred by one microtask so clients do not see the continuation turn as “not running”;
- Budget `maxAttempts` (default 3, hard cap 50), cooldown `cooldownMs` (default 5 s), `providerRetryAfterMs` (>120 s skips);
- Skipped (and logged) when: the master switch is off (`enabled: false`), auto-continue is disabled, code not continuable, strict mode not exhausted, attempts used up, agent gone, inbox already holds **human input** (including DSH 0.3.0's `user-question-reply`), a next turn is queued, the provider asks to wait too long, or strict mode has no turn context.

### Reminders, titles and clicks

- `reminderMs` defaults to 60000 (1 minute); each approval/question gets at most `reminderMax` (default 5) reminders and stops when resolved; `0` disables;
- **Approvals, questions and plan reviews are “action needed” alerts and are not suppressed when DSH is in the foreground.** The plugin never checks focus: the first notification goes out immediately after the grace window (default 1 s, used only to filter automatic decisions), and:
  - Windows toasts play the standard notification sound (`actionSound: true`, set `false` to mute);
  - macOS notifications use the `Glass` sound;
  - Linux `notify-send` uses `-u critical` urgency;
- With parallel tasks keep the default 1-minute × 5 reminders; if the OS has Focus Assist / Do Not Disturb enabled, the system may still mute banners, but the sound and repetition keep prompting;
- Clicking a notification opens `clickUrl` (default `dsh://open`, which focuses DSH) on every supported platform: Windows uses toast protocol activation plus an "Open DSH" button, macOS uses `terminal-notifier -open`, and Linux uses `notify-send -A` or the bundled GJS fallback to open the target through `xdg-open`/`gio open`.
- Titles append a ≤12-character short session label (e.g. `DSH · ✅ Task completed · Designer job`); disable with `titleSessionLabel: false`;

### Sub-agent sessions

- With `notifySubagents: false` (default) all sub-agent start/step/complete/error/approval/question alerts are silent;
- When enabled, labels are `sub-agent <id> (parent <id>)`, completions keep duration/steps, and sub-agents **never auto-continue**.

### Privacy mode

With `privacyMode: true`, OS notifications hide approval reasons, question text and failure details, and only say “Details are available in DSH”; the debug log **still keeps the full copy**.

## Configuration

Every field can be set in the profile patch `config:` block. Unset fields fall back to defaults; a patch row **replaces** its whole `config` block (it is not a deep merge).

| Field | Default | Description |
| --- | --- | --- |
| `enabled` | `true` | Master switch; `false` keeps the plugin mounted but stops notifications and auto-continue (volatile; the settings page applies it live) |
| `showInSettings` | `true` | Show the plugin in the DSH Settings dialog navigation; off keeps the plugin page reachable from the Plugins page row |
| `notifyOnStart` | `false` | Notify on `turn/start` |
| `notifyOnComplete` | `true` | Notify for `completed` / `max-tokens` |
| `notifyOnError` | `true` | Notify for `error` / `blocked` / `interrupted` |
| `notifyOnAbort` | `false` | Notify on user cancellation (`aborted`) |
| `notifyOnStep` | `false` | Notify every `step/start` (debugging) |
| `notifySubagents` | `false` | Notify sub-agent sessions |
| `notifyOnApproval` | `true` | Pending-approval alerts |
| `approvalGraceMs` | `1000` | Approval grace window (0–60000 ms) |
| `notifyOnQuestion` | `true` | Question/plan-review alerts |
| `questionGraceMs` | `1000` | Question grace window (0–60000 ms) |
| `locale` | `zh` | Copy language: `zh` / `en` / `auto` (follows `DSH_LOCALE`/`LC_ALL`/`LANG`); a save keeps the value, so `auto` is never rewritten to a concrete language |
| `reminderMs` | `60000` | Reminder interval for unanswered approvals/questions (0–3600000 ms, 0 disables) |
| `reminderMax` | `5` | Maximum reminders per unanswered approval/question (0–10; 0 keeps only the first alert) |
| `actionSound` | `true` | Play an alert sound for approval/question/plan-review notifications (Windows toast audio, macOS Glass sound; Linux always uses critical urgency) |
| `clickUrl` | `dsh://open` | Target opened when a notification is clicked on any supported platform; a valid `dsh:`/`http:`/`https:` URL, `false` disables |
| `titleSessionLabel` | `true` | Append a ≤12-character short session label to the title |
| `privacyMode` | `false` | Hide sensitive details from OS notifications; the log stays complete |
| `channel` | `auto` | `auto` / `windows` / `macos` / `linux` / `log` / `none`; a **mount-time option** set in the profile patch only (changing it remounts the plugin) |
| `titlePrefix` | `DSH` | Title prefix (≤60 characters; both the settings form and loader enforce the limit) |
| `windowsAppId` | `DSH.TaskNotifier` | Windows toast AppUserModelID; **mount-time option** (needs a remount) |
| `windowsAppName` | `DSH` | Windows toast app name; **mount-time option** (needs a remount) |
| `maxBodyChars` | `240` | Body truncation limit (60–2000) |
| `includePreview` | `false` | Include the model-output preview (lock-screen privacy) |
| `logFile` | `<state dir>/task-notifier.log` | JSONL debug log (default `~/.dsh/task-notifier/task-notifier.log`; `$DSH_HOME` moves the root); relative paths resolve against the state dir; rotates at 256 KB to `.1`; **mount-time option** set in the profile patch only |
| `autoContinue.enabled` | `true` | Enable automatic continuation |
| `autoContinue.message` | `继续` | Prompt text submitted automatically |
| `autoContinue.maxAttempts` | `3` | Automatic continuations per task (hard cap 50) |
| `autoContinue.cooldownMs` | `5000` | Minimum spacing between continuations (0–600000 ms) |
| `autoContinue.requireRetryExhausted` | `true` | `true`: only exhausted retry budgets continue; `false`: continue network/model failures directly |
| `autoContinue.respectProviderRetryAfter` | `true` | Honor `providerRetryAfterMs` (>120 s skips) |
| `autoContinue.retryableCodes` | `EMPTY_RESPONSE,INVALID_TOOL_ARGUMENTS,RATE_LIMIT,SERVER,TIMEOUT,TRANSPORT` | Codes eligible for continuation (case-insensitive; `HTTP_429`/`HTTP_5xx` always continue, `QUOTA` needs the user). The loader accepts either a JSON array or a comma/whitespace-delimited string; the settings page writes an array. The 0.9.0/0.9.1/0.12.0 default lists are migrated on load, a customized list is kept |

**Validation**: invalid values fall back to defaults with a warning; unknown keys (typos in a hand-written patch) are reported too. Warnings go to the Host log and to the debug log as `config.warning`, and are summarized in `plugin.mounted`'s `warnings`. The default failure-code list written by 0.9.0/0.9.1/0.12.0 (a pre-migration sidecar or a patch) is upgraded on load with a warning; a customized list is left untouched.

**Debug log** (the troubleshooting record): default `~/.dsh/task-notifier/task-notifier.log` (`$DSH_HOME` moves the root), outside the npm package, so updating the plugin keeps it; JSONL, UTF-8, 256 KB rotation; POSIX mode `0600` (Windows inherits the user-profile ACL). It **keeps the complete notification titles and bodies**; redact before sharing. Key events: `plugin.mounted`, `plugin.disabled`, `notification.dispatch/sent/failed/fallback/action/closed/opened/open.failed`, `notification.waiter.retired`, `click.unavailable`, `auto-continue.*`, `approval.*`, `question.*`, `channel.fallback`, `settings.migrated/migration.*`, `agent.status`, `observer.error`.

> **Graphical settings**: the plugin declares a `Config` schema (vendored schemastery/cosmokit, MIT) for loader validation and defaults; the page is always reachable through the plugin row's **Configure** button and, while `showInSettings` is on (default), also appears at **Settings → DSH Task Notifier**. It uses DSH 0.3's official settings chain: `inject: ['configForms']` → `ctx.configForms.whileServed(['task-notifier'], …)` → `ctx.configForms.get('task-notifier')`; reads come from `form.getSnapshot()` (value, revision, writable), a save calls `form.mutate(ops, revision)` with `set` operations for the changed fields, and **Restore defaults** sends `unset` operations that clear this plugin's profile overrides. DSH `ConfigEditor` persists the write into the active profile's row `config` and emits `loader/volatile-update`, so it applies live (mount-time options excepted). A write refused because the config changed elsewhere is reported as “changed elsewhere and refreshed”, and the page keeps your draft. The pre-0.13 `~/.dsh/task-notifier/user-settings.json` is only a one-time migration source: after a successful migration it is renamed to `.migrated` and no longer participates in runtime config.

## Notification channels

| Platform | Implementation | Notes |
| --- | --- | --- |
| Windows | `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File lib/win-toast.ps1`, WinRT Toast first, clickable tray-balloon fallback | Title/body travel through environment variables, avoiding command-line escaping; XML-1.0-illegal control characters are stripped first. The identity is DSH: on mount the plugin registers `DisplayName` + `IconUri` under `HKCU\Software\Classes\AppUserModelId\DSH.TaskNotifier`, so the toast header shows the DSH icon/name; the banner uses `assets/icon.png`. A click opens `clickUrl` (default `dsh://open`) and shows “Open DSH”. If registration fails or an older mount passes no AUMID, the script probes that registry key and only then falls back to the PowerShell identity. The balloon fallback pumps its message loop for `BalloonTipClicked` and opens the same target. |
| macOS | `terminal-notifier -title … -message … -open <clickUrl>` when installed; otherwise `osascript -e 'display notification …'` | `terminal-notifier` stores a real click action in Notification Center (`brew install terminal-notifier`; reload the plugin or restart DSH after installing). Without it, the built-in AppleScript fallback still displays notifications but cannot receive clicks; `plugin.mounted` and the debug log record `click.unavailable`. If `terminal-notifier` is present but fails at runtime, the dispatcher automatically retries with `osascript` for that notification (mode `OSASCRIPT_FALLBACK`) rather than losing it. Scripts must be allowed to send notifications in System Settings. |
| Linux | `notify-send -a <titlePrefix> -i assets/icon.png -A default=<label> -- title body` (libnotify >= 0.8), or the bundled `lib/linux-notify-gjs.js` helper (GNOME ships `gjs`) for older libnotify | Requires a desktop-session D-Bus and a notification daemon that advertises the `actions` capability (GNOME Shell, KDE Plasma and dunst do). `notify-send -A` waits in the background for the action and prints its name; the GJS fallback calls `Notify` and listens for `ActionInvoked` on the same connection (GNOME sends that signal unicast to the caller). Background listeners are capped at 64 and progress/completion waiters are retired before approval/question alerts. The plugin then opens `clickUrl` with `xdg-open` (falling back to `gio open`). `--` keeps summaries starting with `-` from being parsed as options. |
| log / none | Log only / fully silent | For debugging, CI or headless environments |

**Channel probing and fallback**: `channel: auto` (and explicit `windows`/`macos`/`linux`) checks at mount whether the OS helper exists; when missing it falls back to `log`, writes `channel.fallback` and warns in the Host log instead of failing every notification silently. `plugin.mounted` records `channelRequested` / `channel` / `channelFallback` and a `click` summary (`target`, `mode`, `clickable`).

**How click-to-open works**: `clickUrl` defaults to `dsh://open`. DSH Desktop registers the `dsh` protocol on Windows, handles `dsh://open` in its macOS `open-url` handler, and declares the scheme in its Linux desktop entry, so the OS hands the click back to DSH and focuses the main window. Windows completes this through WinRT protocol activation; macOS stores it with `terminal-notifier -open`; Linux receives `ActionInvoked` from `notify-send -A default=…` or the bundled GJS fallback and calls `xdg-open` / `gio open`. In browser-only or headless deployments where no desktop protocol handler exists, set `clickUrl` to the DSH Web URL (`http://` or `https://`).

**Delivery policy**: notifications are best-effort and asynchronous; failures never affect task execution. The queue is capped at 20 and drops by priority: `step`/`start` → `complete` → other terminals, with **approval/question alerts dropped last**. Progress toasts time out after 6 s and terminal ones after 12 s; a timed-out Windows toast is killed with `taskkill /T /F` (whole process tree).

**Minimal child environment**: PowerShell / terminal-notifier / osascript / notify-send / gjs / URL openers / reg.exe / taskkill inherit only allowlisted desktop and locale plumbing — Windows: `SystemRoot`/`SystemDrive`/`windir`/`TEMP`/`TMP`/`USERPROFILE`/`HOMEDRIVE`/`HOMEPATH`/`APPDATA`/`LOCALAPPDATA`/`PATH`/`PSModulePath`/`PATHEXT`/`COMSPEC`/`PROCESSOR_ARCHITECTURE`/`USERNAME`; macOS: `HOME`/`PATH`/`TMPDIR`/`LANG`/`USER`/`SHELL`; Linux: `HOME`/`PATH`/`DISPLAY`/`WAYLAND_DISPLAY`/`XAUTHORITY`/`DBUS_SESSION_BUS_ADDRESS`/`XDG_*`/`LANG`/`USER`/`SHELL`/`TMPDIR` (see `lib/child-env.mjs`). **No credential-bearing variable** (API key, token, proxy password) is on that allowlist, so no helper receives one.

## Known limitations

- **Windows toast prerequisites**: requires PowerShell 5.1 and system notification settings; enterprise images with notifications disabled, Focus Assist or Do Not Disturb only leave log entries. Windows 10 (build < 22000) may require a Start-menu shortcut for the unpackaged AUMID; otherwise the fallback identity is used (the notification still appears).
- **Asynchronous delivery**: fire-and-forget; delivery is not guaranteed before process exit. Very short headless tasks may only show `notification.dispatch`.
- **Bounded queue**: extreme bursts drop low-priority notifications; terminal toasts can still be delayed while several sessions fail at once.
- **Not covered**: background-job completions (`job/settled`, DSH already notifies in-app), maintenance `agent/error` outside a turn, and custom plugins that call `userQuestions` directly without producing a tool-call event.
- **Content visibility**: by default the body contains the session title, approval tool/reason, question summary and failure details, which may appear on the lock screen/notification center; set `privacyMode: true` in sensitive environments. For troubleshooting the log **keeps the full copy** (POSIX `0600`, Windows user ACL); redact before sharing.
- **No decision buttons / session deep links**: notifications carry no approve/deny/answer buttons; clicking only opens `clickUrl` (default `dsh://open`) and cannot locate the specific session.
- **Click-to-open prerequisites**: Windows works natively through the toast protocol action and the clickable balloon fallback. macOS needs `terminal-notifier` for clicks (install it with Homebrew; otherwise the plugin warns and falls back to a non-clickable `osascript` notification, including an automatic fallback if `terminal-notifier` fails at runtime). Linux needs `notify-send` >= 0.8 (with `-A`) or the GJS fallback (available on GNOME installations; other desktops without either degrade to a plain notification), a session D-Bus, and a notification daemon that advertises `actions` (GNOME Shell, KDE Plasma and dunst do). Without DSH Desktop, `dsh://open` has no protocol handler — use an `http(s)` Web URL as `clickUrl`.
- **Limited reminders**: 1-minute interval and at most 5 reminders by default (`reminderMax` is configurable), stopping on resolution; an approval/question recorded before the plugin mounted is not retroactively announced.
- **Foreground alerts depend on OS notification settings**: the plugin never suppresses notifications based on focus, so approvals/questions/plan reviews always fire after the grace window; however Windows Focus Assist / Do Not Disturb, macOS Focus, or a missing Linux notification daemon can still mute banners or sounds. `actionSound` can mute the sound; for stronger system-level alerts allow DSH notifications in the OS settings.
- **Sub-agents**: silent by default; enable `notifySubagents` to receive them. Sub-agents never auto-continue.
- **Auto-continue scope**: only network/model-request failures; `AUTH`, `QUOTA`, non-network `UNKNOWN` and user aborts never continue; `HTTP_429`/`HTTP_5xx` count as transient. Strict mode depends on the turn's `llm/retry` chain; after a hot reload without turn context strict mode skips. The budget lives in memory and resets when the process restarts.
- **Language and titles**: copy supports `zh`/`en`; `locale: auto` reads host environment variables only, not a per-client Web language setting, and a save keeps it as `auto` (normalization no longer resolves it). The short title label is capped at 12 characters (truncated with `…`).
- **Channel probing boundaries**: the mount probe only checks that the OS helper exists; it cannot verify notification permissions or that a desktop notification daemon is actually running. Click capability is detected separately (`terminal-notifier`, `notify-send -A`, `gjs`), and the daemon's own `actions` capability is probed through `gdbus` when available, and only remains unknown (falling back to `notify-send -A` delivery) if `gdbus` is absent or the probe fails.
- **Live settings scope**: saving writes the active profile's row `config` (DSH `ConfigEditor`), the same layer as the profile patch, and applies immediately to the running plugin; the notification-channel probe, Windows AUMID registration and log-file handle are fixed at mount, so `channel`/`windowsAppId`/`windowsAppName`/`logFile` are not form fields and need a plugin reload after a patch edit. **Restore defaults** unsets the form fields and returns to the profile patch/defaults.
- **Configuration precedence**: the profile config is the only source; 0.13.0 never reads `user-settings.json` at runtime (it is migrated once on the first mount). If the migration fails (for example when `ConfigEditor` is unavailable), the file is kept but never overrides the runtime config, and the log records `settings.migration.failed/skipped`.
- **AUMID cleanup**: uninstalling the plugin does not remove `HKCU\Software\Classes\AppUserModelId\DSH.TaskNotifier`; delete it manually if needed.
- **Restart for code changes**: the running desktop app does not hot-reload loaded ESM modules; restart DeepSeek Harness after upgrading.
- **Version range**: requires DSH `^0.3.0-rc.5` (verified on 0.3.0-rc.5; the rc.4→rc.5 delta changes no consumed Host/Client surface); DSH 0.4 and later are untested, so verify first and then widen the range.


## Release (maintainers)

`docs/index.json` is now **registry-driven** (the market index script reads the npm registry and lists published versions only). After publishing a release, run `npm run market:index` to regenerate the index and commit the `docs/` changes with it; versions not published to npm never appear in the index.

## Listing authorization

This project authorizes [DSH Plugin](https://dsh-plugin.org/) to list this repository and display its plugin information.

The same authorization applies to any other community plugin directory that indexes this repository.

## Other plugins

- [Temp file](https://github.com/lizhijie429/dsh-root-temp-guard)
- [Push Privacy Guard](https://github.com/lizhijie429/dsh-push-privacy-guard)
- [Runtime Gate](https://github.com/lizhijie429/dsh-plugin-runtime-gate)
