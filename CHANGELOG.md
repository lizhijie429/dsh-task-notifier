# Changelog

DSH Task Notifier（`@lizhijie429/dsh-task-notifier`）的版本变更记录。版本号与 `package.json` 一致；条目按版本倒序，日期取自对应提交。

Notable, user-visible changes per version. Newest first.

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
