/**
 * Cross-platform helpers for a notification's click-to-open action.
 *
 * The Host process is a plain Node child, not Electron, so each platform uses
 * the native command-line surface:
 *
 * - Windows: the WinRT toast activates the configured protocol URL directly;
 *   the tray-balloon fallback opens it from PowerShell.
 * - macOS: `terminal-notifier -open URL` stores a real click action in
 *   Notification Center. AppleScript's `display notification` has no click
 *   callback, so it remains a non-clickable fallback.
 * - Linux: `notify-send -A default=...` (libnotify >= 0.8) prints the chosen
 *   action on stdout; older libnotify falls back to a small GJS helper that
 *   calls Notify and listens for `ActionInvoked` on the same D-Bus connection
 *   (GNOME sends that signal unicast to the caller). Clicking then opens the
 *   URL with `xdg-open` / `gio open`.
 *
 * Only `dsh:`, `http:` and `https:` URLs are ever passed to an OS opener.
 *
 * @module dsh-task-notifier/open-target
 */

import { spawnSync } from 'node:child_process'
import { existsSync as defaultExistsSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { minimalChildEnv } from './child-env.mjs'

/** Standard Linux desktop directories that may be absent from a GUI PATH. */
export const LINUX_EXTRA_DIRS = Object.freeze(['/usr/local/bin', '/usr/bin', '/bin', '/snap/bin'])

/** Standard macOS helper locations, including Homebrew on Apple Silicon and Intel. */
export const MACOS_EXTRA_DIRS = Object.freeze([
  '/opt/homebrew/bin',
  '/usr/local/bin',
  '/opt/local/bin',
  '/usr/bin',
  '/bin',
])

const WINDOWS_DEFAULT_PATHEXT = '.EXE;.CMD;.BAT;.COM'

/**
 * Whether a click target is safe to hand to an OS opener. This mirrors
 * `lib/config.mjs`; validation is repeated at the sink so a direct caller of
 * the notifier cannot bypass it.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isOpenableUrl(value) {
  if (typeof value !== 'string') return false
  const trimmed = value.trim()
  if (trimmed === '') return false
  try {
    const parsed = new URL(trimmed)
    return parsed.protocol === 'dsh:' || parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/** @param {NodeJS.ProcessEnv} env @param {...string} parts */
function homePath(env, ...parts) {
  const home = typeof env?.HOME === 'string' && env.HOME !== '' ? env.HOME : ''
  return home === '' ? [] : [join(home, ...parts)]
}

/**
 * Locate an executable on a platform's PATH plus optional well-known
 * directories. Unlike a shell lookup, this never executes a candidate and
 * never needs shell quoting.
 *
 * @param {string} command
 * @param {NodeJS.ProcessEnv} [env]
 * @param {NodeJS.Platform} [platform]
 * @param {string[]} [extraDirs]
 * @param {(path:string)=>boolean} [existsSyncFn]
 * @returns {string|undefined}
 */
export function findExecutable(
  command,
  env = process.env,
  platform = process.platform,
  extraDirs = [],
  existsSyncFn = defaultExistsSync,
) {
  if (typeof command !== 'string' || command === '') return undefined
  const isWindows = platform === 'win32'
  const pathValue = env?.PATH ?? env?.Path ?? ''
  const pathDirs = pathValue === '' ? [] : pathValue.split(isWindows ? ';' : ':').filter(Boolean)
  const directories = [...new Set([...pathDirs, ...extraDirs.filter((item) => typeof item === 'string' && item !== '')])]
  const extensions = isWindows
    ? String(env?.PATHEXT ?? WINDOWS_DEFAULT_PATHEXT)
        .split(';')
        .map((item) => item.trim())
        .filter(Boolean)
    : ['']
  const hasExtension = isWindows && /\.[A-Za-z0-9]+$/.test(command)
  const candidatesFor = (base) => {
    if (!isWindows || hasExtension) return [base]
    return extensions.map((extension) => `${base}${extension}`)
  }
  const exists = (candidate) => {
    try {
      return existsSyncFn(candidate)
    } catch {
      return false
    }
  }

  if (isAbsolute(command) || command.includes('/') || (isWindows && command.includes('\\'))) {
    for (const candidate of candidatesFor(command)) {
      if (exists(candidate)) return candidate
    }
    return undefined
  }

  for (const directory of directories) {
    for (const candidate of candidatesFor(join(directory, command))) {
      if (exists(candidate)) return candidate
    }
  }
  return undefined
}

/**
 * Pick the macOS notification helper. `terminal-notifier` is preferred because
 * it supports a real click action (`-open`); AppleScript is the built-in
 * fallback that still displays a notification but cannot receive clicks.
 *
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{helper?:{kind:string,command?:string,fallback?:object}, extraDirs?:string[], appDirs?:string[], existsSync?:Function}} [options]
 * @returns {{kind:'terminal-notifier'|'osascript'|'none', command?:string, clickable:boolean, fallback?:{kind:'osascript',command:string,clickable:false}}}
 */
export function resolveMacOSNotificationHelper(env = process.env, options = {}) {
  if (options.helper) {
    return {
      ...options.helper,
      clickable: options.helper.kind === 'terminal-notifier',
    }
  }
  const exists = options.existsSync ?? defaultExistsSync
  const extraDirs = [...(options.extraDirs ?? []), ...MACOS_EXTRA_DIRS, ...homePath(env, 'bin')]
  const osascript = findExecutable('osascript', env, 'darwin', [...extraDirs, '/usr/bin', '/bin'], exists)
  const fallback = osascript ? { kind: 'osascript', command: osascript, clickable: false } : undefined
  const terminal = findExecutable('terminal-notifier', env, 'darwin', extraDirs, exists)
  if (terminal) return { kind: 'terminal-notifier', command: terminal, clickable: true, ...(fallback ? { fallback } : {}) }

  const appDirs = options.appDirs ?? ['/Applications', ...homePath(env, 'Applications')]
  for (const appDir of appDirs) {
    const candidate = join(appDir, 'terminal-notifier.app', 'Contents', 'MacOS', 'terminal-notifier')
    if (exists(candidate)) return { kind: 'terminal-notifier', command: candidate, clickable: true, ...(fallback ? { fallback } : {}) }
  }

  if (fallback) return fallback
  return { kind: 'none', clickable: false }
}

/**
 * terminal-notifier reads option values through NSUserDefaults, which treats a
 * leading `[`, `(`, `{`, `<` or `"` as a property-list value. A single leading
 * backslash keeps arbitrary notification text intact.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeTerminalNotifierValue(value) {
  const text = String(value ?? '')
  return /^[\[({<"]/.test(text) ? `\\${text}` : text
}

/**
 * Build argv for one terminal-notifier notification.
 * @param {string} title
 * @param {string} body
 * @param {{sound?:boolean, clickUrl?:string}} [options]
 * @returns {string[]}
 */
export function buildTerminalNotifierArgs(title, body, options = {}) {
  const args = ['-title', escapeTerminalNotifierValue(title), '-message', escapeTerminalNotifierValue(body)]
  if (options.sound) args.push('-sound', 'Glass')
  if (typeof options.clickUrl === 'string' && options.clickUrl !== '') args.push('-open', options.clickUrl)
  return args
}

/**
 * Resolve the Linux notification binaries once at notifier creation. `gjs`
 * is only the fallback for libnotify < 0.8 (notify-send without -A).
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{extraDirs?:string[], existsSync?:Function}} [options]
 * @returns {{notifySend?:string, gjs?:string}}
 */
export function resolveLinuxNotificationHelpers(env = process.env, options = {}) {
  const extraDirs = [...(options.extraDirs ?? []), ...LINUX_EXTRA_DIRS, ...homePath(env, '.local', 'bin')]
  return {
    notifySend: findExecutable('notify-send', env, 'linux', extraDirs, options.existsSync),
    gjs: findExecutable('gjs', env, 'linux', extraDirs, options.existsSync),
  }
}

/**
 * Check whether this notify-send understands `-A/--action` (libnotify >= 0.8).
 * @param {string|undefined} command
 * @param {NodeJS.ProcessEnv} [env]
 * @param {typeof spawnSync} [spawnSyncFn]
 * @returns {boolean}
 */
export function detectNotifySendActions(command, env = process.env, spawnSyncFn = spawnSync) {
  if (typeof command !== 'string' || command === '') return false
  try {
    const result = spawnSyncFn(command, ['--help'], {
      env: minimalChildEnv('linux', {}, env),
      encoding: 'utf8',
      timeout: 1500,
      windowsHide: true,
    })
    const output = `${String(result?.stdout ?? '')}\n${String(result?.stderr ?? '')}`
    return /--action\b/.test(output) || /(?:^|[\s,])-A(?:\s|,|=|\[|$)/m.test(output)
  } catch {
    return false
  }
}

/**
 * Best-effort probe of the notification daemon capabilities through `gdbus`.
 * A daemon without the `actions` capability still displays notify-send -A
 * notifications, but libnotify exits 1 after showing them; detecting that up
 * front lets the plugin choose plain notify-send and avoid a false failure.
 * Returns undefined when gdbus is unavailable or the call fails.
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{daemonActions?:boolean, extraDirs?:string[], existsSync?:Function, spawnSyncFn?:typeof spawnSync}} [options]
 * @returns {boolean|undefined}
 */
export function detectNotificationDaemonActions(env = process.env, options = {}) {
  if (typeof options.daemonActions === 'boolean') return options.daemonActions
  const extraDirs = [...(options.extraDirs ?? []), ...LINUX_EXTRA_DIRS]
  const gdbus = findExecutable('gdbus', env, 'linux', extraDirs, options.existsSync)
  if (!gdbus) return undefined
  try {
    const result = (options.spawnSyncFn ?? spawnSync)(
      gdbus,
      [
        'call',
        '--session',
        '--dest',
        'org.freedesktop.Notifications',
        '--object-path',
        '/org/freedesktop/Notifications',
        '--method',
        'org.freedesktop.Notifications.GetCapabilities',
      ],
      {
        env: minimalChildEnv('linux', {}, env),
        encoding: 'utf8',
        timeout: 1000,
        windowsHide: true,
      },
    )
    if (!result || result.status !== 0) return undefined
    const output = `${String(result.stdout ?? '')}\n${String(result.stderr ?? '')}`
    if (!output.includes('(')) return undefined
    return /\bactions\b/.test(output)
  } catch {
    return undefined
  }
}

/**
 * Choose the Linux action mode for click-to-open. Modern libnotify uses
 * `notify-send -A`; systems with older libnotify (Ubuntu 22.04 and older)
 * fall back to the GJS helper when GNOME ships `gjs`. When the daemon is
 * known not to advertise `actions`, both are skipped in favour of plain
 * notify-send so the user still gets a notification without a false failure.
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{mode?:'notify-send'|'gjs'|'plain', notifySendActions?:boolean, daemonActions?:boolean, extraDirs?:string[], existsSync?:Function, spawnSyncFn?:typeof spawnSync}} [options]
 * @returns {'notify-send'|'gjs'|'plain'}
 */
export function resolveLinuxClickMode(env = process.env, options = {}) {
  if (options.mode === 'notify-send' || options.mode === 'gjs' || options.mode === 'plain') {
    return options.mode
  }
  const { notifySend, gjs } = resolveLinuxNotificationHelpers(env, options)
  let supportsActions = false
  if (notifySend) {
    supportsActions =
      typeof options.notifySendActions === 'boolean'
        ? options.notifySendActions
        : detectNotifySendActions(notifySend, env, options.spawnSyncFn ?? spawnSync)
  }
  if (supportsActions || gjs) {
    if (detectNotificationDaemonActions(env, options) === false) return 'plain'
    return supportsActions ? 'notify-send' : 'gjs'
  }
  return 'plain'
}

/**
 * Build argv for notify-send. `--` protects titles/body text that starts with
 * `-`; `-A default=...` both adds the clickable default action and makes
 * notify-send wait until the user acts or dismisses it.
 * @param {{appName?:string, iconPath?:string, title:string, body:string, urgency?:string, actionLabel?:string}} options
 * @returns {string[]}
 */
export function buildNotifySendArgs(options) {
  const args = ['-a', options.appName || 'DSH']
  if (options.iconPath) args.push('-i', options.iconPath)
  if (options.urgency === 'critical') args.push('-u', 'critical')
  if (options.actionLabel) args.push('-A', `default=${options.actionLabel}`)
  args.push('--', options.title, options.body)
  return args
}

/**
 * Resolve the ordered list of platform commands that may open a URL. Windows
 * is intentionally not handled here: its WinRT toast and PowerShell balloon
 * fallback use ShellExecute directly, and this module never needs a shell
 * command line for that.
 * @param {string} url
 * @param {NodeJS.Platform} [platform]
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{extraDirs?:string[], existsSync?:Function}} [options]
 * @returns {Array<{command:string, args:string[]}>}
 */
export function resolveOpenCommands(url, platform = process.platform, env = process.env, options = {}) {
  if (!isOpenableUrl(url)) return []
  const target = url.trim()
  const exists = options.existsSync ?? defaultExistsSync
  const extraDirs = options.extraDirs ?? []
  const commands = []

  if (platform === 'darwin') {
    const open = findExecutable('open', env, 'darwin', [...extraDirs, '/usr/bin', '/bin'], exists)
    if (open) commands.push({ command: open, args: [target] })
    return commands
  }

  if (platform === 'linux') {
    const dirs = [...extraDirs, ...LINUX_EXTRA_DIRS, ...homePath(env, '.local', 'bin')]
    const xdgOpen = findExecutable('xdg-open', env, 'linux', dirs, exists)
    if (xdgOpen) commands.push({ command: xdgOpen, args: [target] })
    const gio = findExecutable('gio', env, 'linux', dirs, exists)
    if (gio) commands.push({ command: gio, args: ['open', target] })
    if (/^https?:/i.test(target)) {
      for (const name of ['sensible-browser', 'x-www-browser']) {
        const browser = findExecutable(name, env, 'linux', dirs, exists)
        if (browser) commands.push({ command: browser, args: [target] })
      }
    }
  }

  return commands
}

/**
 * Resolve the first platform command that can open a URL.
 * @param {string} url
 * @param {NodeJS.Platform} [platform]
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{extraDirs?:string[], existsSync?:Function}} [options]
 * @returns {{command:string, args:string[]}|null}
 */
export function resolveOpenCommand(url, platform = process.platform, env = process.env, options = {}) {
  return resolveOpenCommands(url, platform, env, options)[0] ?? null
}
