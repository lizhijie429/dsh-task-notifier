# Changelog

DSH Task Notifier（`@lizhijie429/dsh-task-notifier`）的版本变更记录。版本号与 `package.json` 一致；条目按版本倒序，日期取自对应提交。

Notable, user-visible changes per version. Newest first.

## 0.15.2 — 2026-12-25

- **Plugin details now render the packaged README**: removed `meta.detail` from both locale files so DSH falls back to `README.md` instead of rendering the image-only `docs/DETAIL*.md` preview.
- **Sibling plugin links**: the end of `README.md` / `README.en.md` now links the other DSH plugins by title to their GitHub repositories; `docs/DETAIL*.md` remain supplementary repository docs.
- **Tests**: 238 total (237 pass, 1 platform-specific skip), including a new manifest regression for README fallback and sibling links.

## 0.15.1 — 2026-12-25

- **Field hints use label tooltips everywhere**: the `showInSettings` explanation no longer renders as a persistent line under its checkbox; every explained field now uses a focusable ⓘ button after the label and a fixed, viewport-clamped bubble opened on hover/focus, matching “Click target” and “Eligible failure codes”. The checkbox keeps `aria-describedby` pointing at the same hint text.
- **Docs**: README, DETAIL and CHANGELOG now describe the label-tooltip convention for the `showInSettings` explanation.
- **Tests**: 237 total (236 pass, 1 platform-specific skip).

## 0.15.0 — 2026-12-25

- **Opt-in DSH Settings dialog entry**: the plugin now adds `showInSettings` (default `true` for Task Notifier) to its Host schema and settings page. The `plugins.row.config` plugin page stays always available; the `settings.section` entry and navigation icon are registered only while `showInSettings` is on and follow saves live.
- **Unified settings titles**: the DSH Settings navigation label and page heading now both use the same display name as the Plugins page (“DSH 任务通知” / “DSH Task Notifier”).
- **Windows fallback logging**: when `powershell.exe` is unavailable and no injected test runner exists, the `windows` channel now writes `[notify/log]`, `notification.log` and `notification.fallback-log`, returning `{ ok: true, channel: 'log' }` instead of dropping the alert after only a warning.
- **Docs**: README/README.en, docs/DETAIL*, CHANGELOG and the GitHub Pages landing page document how to open the hidden plugin page and how to toggle the DSH Settings dialog entry.
- **Tests**: 237 total (236 pass, 1 platform-specific skip).

## 0.14.3 — 2026-12-23

- **Re-verified against DSH 0.3.0-rc.5**: the rc.4→rc.5 source diff changes no Host/Client contract this plugin consumes (`turn/end`, `llm/retry`, `approval/*`, `agent/status`, `session/header`, inbox and settings slots are unchanged); the `engines.dsh` baseline moves to `^0.3.0-rc.5`. A real DSH 0.3.0-rc.5 headless verification passed 13 checks with 0 failures (L4 scenarios skipped because this plugin ships no scenario config).
- **Fixed pending reminders outliving a live disable**: an approval or question reminder already scheduled in the grace window now re-checks `enabled`, `notifyOnApproval` / `notifyOnQuestion` and sub-agent visibility when it fires; turning a switch off drops the pending alert instead of still raising an OS notification. `emit` also enforces the master switch. Regression tests cover all three switches.
- **Tests**: 236 total (235 pass, 1 Windows-only skip).
## 0.14.2 — 2026-12-23

- **GitHub Pages landing page**: the page now includes a DSH plugin family section linking the other three plugins while marking this page as current; README adds the project-page link. Package behavior is unchanged.

## 0.14.1 — 2026-12-21

- **General Settings-aligned section cards**: the five grouped settings cards now use DSH General Settings' 0.5px `--dsw-alias-settings-card-stroke` border, `--dsw-alias-settings-card-fill` surface, `--dsw-radius-xl` (20px) corners and 16px padding; inner row rules use the same 0.5px `--dsw-alias-border-l2` hairline. The master-switch, grouped and footer cards share the same surface; labels and controls keep their existing placement.
- **Tests (233 total; 232 pass, 1 Windows-only skip)**: the client suite now asserts the card border, fill, radius, padding and row-rule tokens in addition to the existing layout and menu checks.

## 0.14.0 — 2026-12-20

- **Cross-platform click-to-open**: clicking a notification now opens `clickUrl` (default `dsh://open`, which focuses DSH Desktop) on Windows, macOS and Linux. DSH Desktop already registers the `dsh` scheme on all three platforms (Windows registry + `second-instance`, macOS `open-url`, Linux desktop entry), so the click returns to the app instead of being a Windows-only feature.
- **Windows**: WinRT toasts keep protocol activation and the localized “Open DSH” action button; `clickUrl` and `locale` are read from the live config on every dispatch. The tray-balloon fallback pumps the WinForms message loop for `BalloonTipClicked`, opens the same target with `Start-Process`, truncates to Shell balloon limits and always disposes its icon. `appLogoOverride` is emitted only for raster artwork (ICO is rejected by ToastGeneric), and the PowerShell helper is ASCII-only plus SystemRoot-probed so Windows PowerShell 5.1 parses and runs it even without a UTF-8 BOM or stripped PATH. A dry-run hook validates the generated XML with the .NET parser.
- **macOS**: `terminal-notifier -open` is preferred when installed (PATH, Homebrew `/opt/homebrew/bin` + `/usr/local/bin`, MacPorts, `~/bin`, or the app bundle), with property-list-safe escaping and the existing `Glass` alert sound. If `terminal-notifier` is absent the plugin uses the built-in `osascript` notification, marks it degraded/non-clickable and warns once at mount. If `terminal-notifier` exists but fails at runtime, the plugin automatically falls back to `osascript` for that notification instead of losing it.
- **Linux**: when libnotify >= 0.8 is available, `notify-send -A default=<label>` waits in the background for the action and prints its name; the plugin then opens the target through `xdg-open` (falling back to `gio open`, then `sensible-browser` for web URLs). Older libnotify falls back to a bundled GJS helper (`lib/linux-notify-gjs.js`, available on GNOME installations) that calls `Notify` and listens for `ActionInvoked` on the same D-Bus connection — GNOME sends that signal unicast to the Notify caller, so a separate `gdbus monitor` connection cannot receive it. Interactive listeners no longer hit the old 8-second command timeout, do not block the dispatch queue, are capped at 64 (retiring progress/completion waiters before approval/question alerts), and are terminated on plugin unload. When `gdbus` is available the mount probe also checks the notification daemon's `actions` capability so a plain-only daemon degrades cleanly instead of reporting a false `notify-send -A` failure.
- **Reliability and diagnostics**: channel probing now also checks `SystemRoot` on Windows and standard `/usr/bin`-style directories on macOS/Linux so a stripped GUI PATH does not degrade to logging. Notification queue failures resolve every queued entry, dispatch after `dispose()` is rejected, Linux helpers receive `XAUTHORITY`, and click targets are revalidated at the sink (only `dsh:`, `http:`, `https:`; no shell interpolation). `createNotifier()` reports `clickMode`/`clickable` and exposes `dispose()`, and `plugin.mounted` records the click target, mode and capability.
- **Settings and docs**: the settings page labels the feature as notification click-to-open and adds a platform-specific tooltip; README (zh/en), DETAIL (zh/en), locale metadata and the landing page describe the Windows/macOS/Linux requirements and Web-mode `http(s)` alternative.
- **Tests (232 total; 231 pass, 1 Windows-only skip)**: `test/open-target.test.mjs` covers executable discovery, macOS helper/fallback selection, terminal-notifier escaping, notify-send action detection, GJS resolution and opener precedence; `test/linux-notify-gjs.test.mjs` runs the GJS helper logic in a VM for Notify/action/close/error paths; notify tests cover live `clickUrl`, macOS runtime fallback, Linux action callbacks, waiter capping, opener fallback from `xdg-open` to `gio open`, disposed dispatch, Windows PowerShell parser and XML dry-run validation.

## 0.13.5 — 2026-12-20

- **Fixed**: `autoContinue.retryableCodes` now accepts both a JSON array and the comma/whitespace-delimited string already supported by runtime normalization and the settings form. A profile patch using `TIMEOUT,SERVER` no longer fails loader validation before normalization can run.
- **Fixed**: `titlePrefix` is bounded to 60 characters in both the Schemastery schema and the settings form, matching the runtime truncation instead of silently changing a saved value.
- **Fixed**: `clickUrl` is validated with the platform URL parser and restricted to `dsh:`, `http:` and `https:`, matching runtime fallback behavior.
- **Updated**: vendored Schemastery/Cosmokit are aligned with DSH 0.3.0-rc.4 (`3.20.1` / `1.10.1`).
## 0.13.4 — 2026-12-20

- **Dropdown popups now use DSH's shared Menu primitive**: native `<select>` controls were replaced by a button trigger plus `@deepseek-ai/dsh-client-ui-primitives/client`'s `Menu`, so the open panel now has the same rounded surface, selected check, hover treatment and keyboard navigation as General Settings → Language. The trigger keeps the 36px filled-selector styling and right-edge alignment. The client dependency is declared explicitly in `dsh.client.inject`.

## 0.13.3 — 2026-12-20

- **Settings dropdowns now align with DSH General Settings**: native selects use the published `--dsw-alias-bg-module-platform`, `--dsw-alias-interactive-bg-hover` and `--dsw-radius-md` tokens instead of the non-existent `--dsw-specific-selector`, shrink to their content and sit flush with the right edge of the control column. Labels remain left-aligned, while selects, text inputs and checkboxes now share the same right edge; the fixed-width control wrapper no longer leaves a large empty strip after a dropdown. Regression tests cover the theme tokens, hover state and right-alignment rule.

## 0.13.2 — 2026-12-20

- **Settings navigation now uses DSH-style SVG artwork**: the Settings sidebar bell is a 16×16 monochrome outline glyph with `currentColor` and the DSH 1.3px stroke. Gradients, fills and the custom inactive opacity were removed so the shell owns active/inactive colour.
- **Marketplace and plugin-row artwork is unchanged**: the full-colour bell from `assets/plugin-icon.svg` still identifies the plugin in the Plugins list and market cards.
- **Tests**: the client contract now asserts the 16×16 monochrome outline SVG and that the shell, rather than the plugin, owns selection opacity; the full suite remains green.

## 0.13.1 — 2026-12-20

- Settings controls now follow DSH General Settings: selects use the filled 36px control with a custom chevron, and text inputs use the darker DSH settings border.
- README was shortened to focus on the plugin problem, core behavior, installation, usage and essential configuration.

## 0.13.0 — 2026-12-20 · DSH 0.3 official settings chain

- **Settings now persist through DSH 0.3's official chain** instead of the plugin's own sidecar: the page injects `configForms`, follows its own `task-notifier` namespace through `ctx.configForms.whileServed([...])`, reads `form.getSnapshot()` and saves with one `form.mutate(ops, revision)` of `set` operations for the changed fields; “Restore defaults” unsets them to fall back to the profile patch/inherited values. DSH `ConfigEditor` writes the active profile's row `config`, and the loader's `loader/volatile-update` applies it live. The `/task-notifier/config` HTTP route, `lib/config-api.mjs` and the runtime merge of `user-settings.json` are gone.
- **One-time sidecar migration**: on the first mount, an existing `~/.dsh/task-notifier/user-settings.json` is copied into the profile config through `configEditor.edit(entry, …)` and renamed to `user-settings.json.migrated`. A failed or unavailable migration keeps the file (nothing is lost) but never overrides the runtime config again; the incident is logged as `settings.migration.skipped/failed`. Settings written before 0.13 now survive in the profile patch.
- **`locale: auto` is preserved**: normalization keeps the configured `auto`, and only copy selection resolves it (`zh`/`en` by host environment). Saving the settings page no longer rewrites it to a concrete language.
- **Mount-time options removed from the settings form**: `channel`, `windowsAppId`, `windowsAppName` and `logFile` are no longer `.volatile()`, so they are profile-patch options; changing one remounts the plugin (the channel probe, Windows AUMID registration and log file handle are created in `apply()`). The page no longer shows them, and the README lists them as mount-time options.
- **New top-level `enabled` master switch** (default `true`, volatile): `false` keeps the plugin mounted but stops notifications and auto-continue (observer and notifier entry checks, `plugin.disabled` log). The settings page shows it as the first card and explains the disabled state.
- **Auto-continue defaults tightened**: `requireRetryExhausted` now defaults to `true` (only exhausted retry budgets continue) and `retryableCodes` defaults to the six codes DSH 0.3 retries by default (`EMPTY_RESPONSE`, `INVALID_TOOL_ARGUMENTS`, `RATE_LIMIT`, `SERVER`, `TIMEOUT`, `TRANSPORT`). `MALFORMED_RESPONSE`, `STREAM_CLOSED` and `PI_AI_ERROR` no longer continue by default, but can be re-added in `autoContinue.retryableCodes`. The 0.12 default list is migrated on load with a `config.warning`; a customized list is kept. Network-shaped `UNKNOWN` failures still continue when their retry budget is exhausted.
- **Field hints can no longer be clipped and are keyboard reachable**: the label tooltip moved from an absolutely positioned bubble inside the settings scroll pane to a `position: fixed` bubble placed by `tipPlacement` (viewport clamping, flip below when the row is near the top, arrow offset kept on the button, closes on scroll). The ⓘ affordance is now a real `button` with `aria-label`, `aria-describedby` and `aria-expanded`, opens on hover or focus, and closes on blur/Escape. New pure-function placement tests cover the clamping and flip geometry.
- **Settings navigation icon**: the client registers `settings.section.icon` with the same `task-notifier` id and draws the bell from `assets/plugin-icon.svg`, so the Settings sidebar no longer falls back to the default glyph.
- **Docs and tests**: README (zh/en) now describe the profile/ConfigEditor save path, the one-time migration, the mount-time options, the new defaults and the accessible tooltip; the landing page version and the settings screenshot caption were corrected; `docs/DETAIL*.md` got a feature/config/limitations summary. Test suite: 191 tests (190 pass + the POSIX permission case skipped on Windows), including new migration, settings-op, tooltip-placement and `enabled` coverage.

## 0.12.0 — 2026-12-19

- **Settings cards now stack one per row**: the card grid moved from two columns to a single column. The DSH settings panel gives the page roughly 580px while the viewport stays wide, so the old `max-width: 860px` media query never fired and every card stayed at about 280px — with a 260px control beside it, each label column collapsed to one character per line.
- **The two rows that carry an explanation now show it in a label tooltip**: “Retryable failure codes” and “Log file path” replaced their hint line under the control with an info icon after the label; hovering the icon opens a dark Element Plus-style bubble (rounded corners, arrow, fade-up, 280px max width) and the rows are shorter without the extra line. The hint text stays in the DOM, so the control's `aria-describedby` still resolves for screen readers.
- **Tests**: 169 tests (168 pass + 1 POSIX skip); the rendered-form test now also asserts the tooltip markup and its `aria-describedby` link.

## 0.11.1 — 2026-12-19

- **New plugin icon in the official DSH artwork language**: plugin rows, the details page and the marketplace card now use `assets/plugin-icon.svg` — a 36×36 canvas with a short light-blue→deep-blue gradient, white detail and one teal accent, and no drawn background (Plugin Manager draws the rounded tile). The previous row icon was a copy of the DSH app icon, which made the row read as a DSH logo rather than as this plugin's mark.
- **Toast branding is unchanged**: `assets/icon.png` still ships the DSH artwork that the Windows toast banner, the registered AUMID and Linux `notify-send` consume, so notifications keep their DSH identity.
- **Manifest and artwork pipeline**: the `./icon` export now resolves to `assets/plugin-icon.svg`; the market index script and the landing page's favicon/header use the same SVG. Configuration, runtime code and packaged modules are unchanged.
- **Tests**: 168 tests (167 pass + 1 POSIX skip).

## 0.11.0 — 2026-12-19

- **Settings page rebuilt around the Push Privacy Guard layout**: a hero with the title, subtitle and an “Applies live” badge; the six grouped cards now flow into a responsive two-column grid; fields use label-left/control-right rows (long inputs such as the retryable-code list span the full row) separated by dashed rules; a bottom “Save and apply” card collects Save / Discard changes / Restore defaults and the unsaved counter; save, failure and reset feedback moved to a bottom-right toast. The page is still a React component registered in `settings.section` / `plugins.row.config`; there is no iframe and no new API.
- **Changed**: Save is disabled until something actually differs from the loaded snapshot, and Discard changes reports its result. Configuration, persistence (`user-settings.json`) and the settings API are unchanged.
- **Tests**: the style regression now accepts every published `--dsw-alias-*` token (and still rejects `--dsh-*`), and new cases cover the dirty counter, the fully rendered form tree and empty numeric fields; 168 tests (167 pass + 1 POSIX skip).

## 0.10.2 — 2026-12-19

- **Settings page theme tokens fixed**: the page referenced `--dsh-text-secondary`, `--dsh-border-color`, `--dsh-input-background`, `--dsh-accent-color`, `--dsh-danger-color` and `--dsh-success-color`. DSH 0.3 publishes none of those names, so every value silently resolved to its hard-coded fallback and the page kept light-mode colors in dark mode. They now use the published `--dsw-alias-*` tokens (`label-secondary`, `border-l1`, `bg-layer-2`, `brand-primary`, `state-error-primary`, `state-success-primary`). No configuration or behavior change.
- **Tests**: a regression test scans the browser half and rejects any `--dsh-*` theme variable or any `--dsw-alias-*` name outside the published set.

## 0.10.1 — 2026-12-19

- **Settings and the debug log moved out of the installed package**: both now live in the user-level state directory `~/.dsh/task-notifier/` (`user-settings.json`, `task-notifier.log`), still honoring `$DSH_HOME`. `pnpm`/`npm` replace the package directory on every update, which previously reset every GUI-saved setting and dropped the log; the sidecar, the log and its rotated generation now survive install, update and uninstall. A sidecar left by an older version inside `<plugin dir>/state/user-settings.json` is not migrated automatically (the update usually clears the package directory first); copy it to `~/.dsh/task-notifier/user-settings.json` when it still exists.
- **The install docs are now npm-only**: README (zh/en) present the npm bundle (plugin page / `dsh plugin add`) as the only supported install and update source, document overriding config with `- id: task-notifier` (never a second `insert` row), and add a migration section for profiles that still carry the old absolute-path mount — that leftover row shadows the bundle's row, so every update fails at the enable step and even the rollback reinstall fails. The absolute-path snippet is demoted to a temporary `--patch` debugging aid that must not be written into a profile.
- **Tests**: the suite now covers the state-directory resolver (default `~/.dsh`, `$DSH_HOME`, `~` expansion, blank override) and the relocated settings sidecar; 164 tests (163 pass + 1 POSIX permission case skipped on Windows).

## 0.10.0 (re-verified) — 2026-12-19 · DSH 0.3.0-rc.4

- **Re-verified against the newest DSH release**: the installed runtime and npm `latest` are both `0.3.0-rc.4` (0.3.0 line: alpha.1, rc.1–rc.4). Nothing this plugin consumes changed, so only the declared range moves: `engines.dsh` is now `^0.3.0-rc.4` instead of `^0.3.0-rc.1`. The previous `^0.3.0-rc.1` range already accepted rc.4, so no installation was ever blocked by the missing bump; the change keeps the declaration honest about what was actually tested.
- **Upgrade guides `rc.1 → rc.4` reviewed**: `v0.3.0-rc.1/cua-bundle-retired`, `v0.3.0-rc.2/chat-tools`, `computer-use-skill`, `cua-default-enabled`, `cua-native-cleanup`. All are Computer Use / Chat-preset / source-build cleanup changes; none touches a Host event, service, config field, session event, or Client slot this plugin reads.
- **Host surfaces re-checked against rc.4 sources**: `known-event-types.ts` still lists every consumed durable event (`turn/start`, `turn/end`, `step/start`, `user/message`, `assistant/message`, `session/title`, `approval/asked`/`decided`, `llm/retry`/`llm/retry-started`, `tool/call`, `tool/result`, `tool/ptc-dispatch-start`, `tool/ptc-dispatch`); `SESSION_FORMAT_VERSION` is still 4; the seven `TurnEndReasonMap` variants are unchanged; `approval/asked` is still `{id, toolName, callId?, reason?}` and `approval/decided` `{id, outcome}`; `llm/retry` still carries `turn`/`mode`/`retry`/`maxRetries`; `session/title` still carries `title`; PTC dispatch still exposes `subCallId`/`name`/`arguments`/`content`/`isError`; `SessionHeader` still has `cwd`/`parentSession`/`origin`/`delegationDepth`; `AgentStatus` is still `idle | running`; `agent.inbox` and `agent.followup(message)` are unchanged; `ctx.agents.get(id)` and `loader/volatile-update` are unchanged; `webServer.register()` and `webServer.protocol` are unchanged with `auth` still defaulting to `required`; `DEFAULT_RETRYABLE_CODES` is still `EMPTY_RESPONSE`, `INVALID_TOOL_ARGUMENTS`, `RATE_LIMIT`, `SERVER`, `TIMEOUT`, `TRANSPORT`; the manual-continue set still includes `STREAM_CLOSED` and `INVALID_TOOL_ARGUMENTS`.
- **Client surfaces re-checked** against rc.4: `dsh-client-modules` still resolves a path-like (`file:`) row through the nearest `package.json`, still requires `dsh.client.platform === 'web'` plus an `exports["./client"]`, and still keys the browser module id by that package name; `parseDshClient` still accepts `platform`/`inject`/`external`/`immediately`. `ctx.locale.register(ns, {zh, en})` still takes flat `Record<string,string>` dictionaries resolved with one property read, so the 0.10.0 dotted-key flattening remains correct. `ctx.slots.register` still validates `list` → `id` and `keyed` → `key`, and still copies `key/id/order/label/priority` plus `locale`/`registrant`/`module`; `settings.section` is still a `list` slot with owner props `{close}`; `plugins.row.config` is still `keyed` by `<package name>#<row id>`. React is still supplied as 19.3.x through the module table. `@deepseek-ai/schemastery` is now 3.20.1 and `cosmokit` 1.10.1 — still symbol-compatible with the vendored 3.18.5/1.8.6 (`Symbol.for('cosmokit.volatile.write')`).
- **Runtime confirmation**: the plugin mounts on rc.4 (`plugin.mounted`, Node v24.22.3), re-registers the settings route, and produced real end-to-end traffic during the check — a `turn/end` `error` at 07:49 triggered `auto-continue.pending` → `notification.dispatch` (phase `error`) → `agent/status idle` → `auto-continue.sent` (attempt 1/3) → `notification.sent` (`channel=windows`, `mode=TOAST_OK`), which exercises both the notification path and the failure-recovery path. `161` tests pass (160 + 1 POSIX skip).

## 0.10.0 — 2026-12-14 · DSH 0.3.0-rc.1 compatibility pass

- **Fixed the row that went inactive after the DSH 0.3 upgrade**: `engines.dsh` was `>=0.2.1-0 <0.2.3-0`, so DSH 0.3.0-rc.1 refused the plugin with `incompatible-version`; the loader row showed `inactive` and neither notifications nor auto-continue ran. The range is now `^0.3.0-rc.1`. `engines.node` stays `>=24.9` because that is what this code needs; DSH owns the higher host requirement.
- **Verified every consumed surface against the running 0.3.0-rc.1 runtime and its sources** — none needed a migration: durable `session/event` types (`turn/start`, `turn/end`, `step/start`, `user/message`, `assistant/message`, `session/title`, `approval/asked`, `approval/decided`, `llm/retry` and `llm/retry-started`, `tool/call`, `tool/result`, `tool/ptc-dispatch-start`, `tool/ptc-dispatch`) with their 0.3 payload shapes; the seven `turn/end` reasons (`completed`, `aborted`, `blocked`, `error`, `max-tokens`, `interrupted`, `forked` — the last stays silent); `agent/status` (`idle`/`running`); `session/disposed`; `loader/volatile-update`; `ctx.agents.get()`; `agent.followup()` and `agent.inbox`; `SessionHeader.origin`/`delegationDepth`/`cwd`/`parentSession`; `webServer.register({ kind: 'exact' })` (the route keeps the default `auth: 'required'`, admitted by the desktop's `dsh-desktop-session` cookie) and `webServer.protocol`; the `settings.section` and `plugins.row.config` client slots with `ctx.locale.bind/register` and `ctx.slots.inject/register`; and the `dsh://open` deep link.
- **Added DSH 0.3's `INVALID_TOOL_ARGUMENTS`** to the default `autoContinue.retryableCodes`: DSH 0.3 retries the code by default and offers its own manual continue for it. A `state/user-settings.json` or patch still carrying the 0.9.1 default list is upgraded on load with a `config.warning`, the same way the pre-0.9.1 list already was.
- **Fixed the settings page copy on non-Chinese hosts**: DSH's client locale service stores a flat `key -> string` map and resolves one property per lookup, so the nested `{sections: {...}}` dictionary the page registered made every `sections.*`/`fields.*`/`sectionHints.*` lookup miss and fall back to this plugin's local copy. The dictionaries are now flattened to dotted keys before registration (the nested copy stays the fallback translator's source), and a regression test asserts the flat keys.
- **Upgrade guides reviewed** for `0.2.2-rc.5 → 0.3.0-rc.1`; none applies to a surface this plugin uses. `v0.2.2-rc.3` settings-section/plugins-page, `v0.2.2-rc.5` office/session-query/system-prompt, `v0.2.3-alpha.1` Node 24.22.3 (now reflected in `engines.node`), `v0.2.3-alpha.2` dynamic client packages, React 19, theme/responsive standard props, factory/list DOM roots, tool registry roots, `v0.2.3-alpha.3` `ctx.emit` error isolation and listener-removal snapshots (every listener here is individually guarded), session data/store construction and message feedback (not used), `v0.2.3-alpha.4` agent creation registry (this plugin already reads `ctx.agents`), session panel activities, projections, exec-host and pi-ai catalogs (not used), and `v0.3.0-alpha.1` `client-ui-rewind` removal (not used).
- **Documented remaining risks**: the vendored `@deepseek-ai/schemastery` 3.18.5 / `@deepseek-ai/cosmokit` 1.8.6 stay verified against DSH 0.3's 3.20.0 / 1.10.0 because volatile config interop uses registry symbols (`Symbol.for('cosmokit.volatile.write')`) in both; the plugin row is patch-inserted, so the Configure button remains bundle-only; DSH 0.3's manual continue button and this plugin's automatic continuation coexist.
- **Docs**: README (`zh`/`en`), the landing page and both plugin meta descriptions now state the `^0.3.0-rc.1` / Node `>=24.22.3` requirement and the new default code list. Regenerate the market index (`npm run market:index`) after committing, since it pins HEAD.

## 0.9.1 — 2026-12-07 · DSH 0.2.2-rc.5 compatibility pass

- **Compatibility** validated against the running DSH 0.2.2-rc.5 (latest npm `latest`): every consumed surface still matches — `session/event`, `agent/status`, `session/disposed`, `loader/volatile-update`, `webServer.register`/`protocol`, the seven `turn/end` reasons, the `approval/*` and `llm/retry` payloads, `SessionHeader.origin`/`delegationDepth`, `agent.followup()`/`agent.inbox`, and the `settings.section`/`plugins.row.config` client slots. No upgrade guide between rc.1 and rc.5 requires a migration.
- **Fixed** the auto-continue failure-code baseline: it now mirrors DSH 0.2.2's `LLM_FAILURE_CODES`/`RETRY_CODE_CHOICES` (`MALFORMED_RESPONSE` and `STREAM_CLOSED` were missing; `AI_ERROR`, `PROVIDER`, `MODEL`, `OVERLOADED`, `NETWORK`, `CONNECTION`, `ECONNRESET`, `ECONNREFUSED`, `ETIMEDOUT`, `ENOTFOUND`, `EAI_AGAIN` and `SOCKET` never matched a DSH code). Transient provider statuses `HTTP_429`/`HTTP_5xx` now continue too; `QUOTA` stays manual.
- **Migration**: the pre-0.9.1 default code list in `state/user-settings.json` or a profile patch is upgraded on load with a `config.warning`; a customized list is left untouched.
- **Narrowed** `engines.dsh` to `>=0.2.1-0 <0.2.3-0`: DSH's compatibility check runs with `includePrerelease`, so the previous `<0.3.0` would have accepted untested 0.2.3 prereleases.
- **Docs**: the compatibility claim now names `0.2.2-rc.5`; the "Configure" button is documented as bundle-only, because an absolute-path row is not part of any bundle and only the Settings section is reachable.

## 0.9.0 — 2026-11-16 · first public release on npm

- **Fixed** the graphical settings page: it now saves through the plugin's own same-origin settings API and a JSON sidecar (`state/user-settings.json`), because DSH's settings service rejects writes for a row that comes from a home patch.
- **Fixed** the debug log disabling itself: `lib/file-log.mjs` called an undefined `ensurePrivateMode()` after every successful write, so each mount kept only its first flushed batch and silently dropped the rest. The dead call was removed and a multi-batch + rotation regression test was added.
- **Security** replaced the real Windows account name used in the OEM code-page test with a synthetic string.
- **Packaging** hardening: `.gitattributes`, a defensive `.npmignore`, `prepublishOnly` (tests run before publish), `engines.node >= 24.9`, and `./lib/*` + `./assets/*` export subpaths. Published payload verified at 29 files, zero runtime dependencies.
- First version published to npm; listed in the plugin market index served from GitHub Pages.

## 0.8.0 — 2026-11-06

- Added the graphical settings page: a Host `Config` schema (vendored schemastery/cosmokit) plus a client UI reachable from **DSH Settings → Task Notifier** and the plugin row's **Configure** button.

## 0.7.0 — 2026-11-06

- Approvals, user questions and plan reviews now raise faster, audible action alerts with repeating reminders.

## 0.6.0 — 2026-11-06

- Privacy and security pass: minimal child environment for notification helpers (no credential variables), `privacyMode` to hide sensitive details from OS notifications, owner-only debug-log permissions, and human-reply detection to stop reminders.

## 0.5.0 — 2026-11-06

- Added notification-channel probing with `log` fallback, short session labels in titles, a Linux icon path and macOS CI coverage.

## 0.4.0 — 2026-11-06

- Friendlier notifications: click-to-focus on Windows toasts, repeating reminders with sound, and localized (zh/en) copy.

## 0.3.1 — 2026-11-06

- Covered PTC and timed-pending user questions; resolved state is now logged.

## 0.3.0 — 2026-11-06

- Adapted to DSH 0.2.2: alerts for user questions and plan reviews.

## 0.2.5 — 2026-11-04

- Review pass: approval queue priority, failed-mount latch release, subagent completion coverage.

## 0.2.4 — 2026-11-04

- Notify pending DSH approvals (`notifyOnApproval`, with a grace window).

## 0.2.3 — 2026-11-04

- Batched log writes, killed the whole toast process tree on timeout, Linux app name, dead-code removal, duplicate-mount guard.

## 0.2.2 — 2026-11-04

- Mid-turn continue, subagent notifications, label retention, bounded queue, UNKNOWN network fallback.

## 0.2.1 — 2026-11-04

- Restored the `agents` injection and auto-continue on network/model failures.

## 0.2.0 — 2026-11-03

- Aligned with current DSH: session titles, optional `agents` service, configuration hardening.

## 0.1.2 — 2026-11-03

- Admit auto-continue after the idle dispatch.

## 0.1.1 — 2026-11-03

- Robust auto-continue accounting, provider backoff, notification hardening.

## 0.1.0

- Initial development (turn-status notifications and auto-continue).
