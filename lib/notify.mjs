/**
 * Operating-system notification dispatch.
 *
 * The plugin runs inside the DSH Host process (a plain Node child process),
 * not inside Electron, so it cannot use Electron's `Notification`. Each
 * platform gets its native, self-contained command instead:
 *
 * - Windows: `powershell.exe -File win-toast.ps1` (WinRT toast with protocol
 *   activation and an action button, clickable tray-balloon fallback)
 * - macOS: `terminal-notifier` with `-open` when installed (real click
 *   action), otherwise `osascript display notification` (no click callback)
 * - Linux: `notify-send` with `-A default=...` and an action listener, or a
 *   GJS Notify/ActionInvoked fallback for libnotify < 0.8
 * - fallback: the Host logger (and the plugin debug log)
 *
 * Every dispatch is fire-and-forget: the agent loop must never wait for a
 * desktop notification. Linux action listeners wait in the background while
 * the dispatch queue moves on.
 *
 * @module dsh-task-notifier/notify
 */

import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { minimalChildEnv } from './child-env.mjs'
import { messagesFor } from './i18n.mjs'
import {
  buildNotifySendArgs,
  buildTerminalNotifierArgs,
  findExecutable,
  isOpenableUrl,
  resolveLinuxClickMode,
  resolveLinuxNotificationHelpers,
  resolveMacOSNotificationHelper,
  resolveOpenCommands,
} from './open-target.mjs'

const TOAST_SCRIPT = fileURLToPath(new URL('./win-toast.ps1', import.meta.url))
const LINUX_ICON = fileURLToPath(new URL('../assets/icon.png', import.meta.url))
const GJS_NOTIFY_HELPER = fileURLToPath(new URL('./linux-notify-gjs.js', import.meta.url))

/**
 * Resolve the effective OS channel.
 * @param {string} configured - `auto`, `windows`, `macos`, `linux`, `log`, `none`
 * @param {NodeJS.Platform} [platform]
 * @returns {'windows'|'macos'|'linux'|'log'|'none'}
 */
export function resolveChannel(configured, platform = process.platform) {
  if (configured === 'none' || configured === 'log') return configured
  if (configured === 'windows' || configured === 'macos' || configured === 'linux') return configured
  if (configured !== 'auto') return 'log'
  if (platform === 'win32') return 'windows'
  if (platform === 'darwin') return 'macos'
  if (platform === 'linux') return 'linux'
  return 'log'
}

/**
 * Find an executable on PATH without spawning it. The plugin only needs an
 * availability check at mount; a missing OS helper must fall back to `log`
 * instead of silently failing every dispatch.
 * @param {string} command
 * @param {NodeJS.ProcessEnv} [env]
 * @param {NodeJS.Platform} [platform]
 * @returns {string|undefined}
 */
export function findExecutableOnPath(command, env = process.env, platform = process.platform) {
  return findExecutable(command, env, platform, [])
}

const CHANNEL_EXTRA_DIRS = Object.freeze({
  darwin: ['/usr/bin', '/bin'],
  linux: ['/usr/local/bin', '/usr/bin', '/bin', '/snap/bin'],
})

/**
 * Pick the channel that can actually deliver on this machine. `auto` already
 * maps by platform, but a Linux box without `notify-send` (or a blocked
 * PowerShell install) must degrade to logging with a visible warning instead
 * of failing every notification. Known OS directories are probed after PATH
 * so a GUI process with a stripped PATH still finds the platform helper.
 * @param {string} configured
 * @param {NodeJS.Platform} [platform]
 * @param {NodeJS.ProcessEnv} [env]
 * @param {{existsSync?:Function, extraDirs?:string[]}} [options]
 * @returns {'windows'|'macos'|'linux'|'log'|'none'}
 */
export function resolveEffectiveChannel(configured, platform = process.platform, env = process.env, options = {}) {
  const channel = resolveChannel(configured, platform)
  const extraDirs = options.extraDirs ?? CHANNEL_EXTRA_DIRS[platform] ?? []
  const find = (command) => findExecutable(command, env, platform, extraDirs, options.existsSync)
  switch (channel) {
    case 'windows':
      return resolveWindowsPowerShell(env, options.existsSync) ? 'windows' : 'log'
    case 'macos':
      return find('osascript') ? 'macos' : 'log'
    case 'linux':
      return find('notify-send') ? 'linux' : 'log'
    default:
      return channel
  }
}

/**
 * Locate `powershell.exe` for the toast script. The SystemRoot candidate is
 * checked first so a GUI process with a stripped PATH still finds Windows
 * PowerShell 5.1; PATH is used as a fallback.
 * @param {NodeJS.ProcessEnv} [env]
 * @param {(path:string)=>boolean} [existsSyncFn]
 * @returns {string|undefined}
 */
export function resolveWindowsPowerShell(env = process.env, existsSyncFn = existsSync) {
  const systemRoot = env.SystemRoot ?? env.windir ?? env.SYSTEMROOT
  if (systemRoot) {
    const candidate = `${systemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`
    try {
      if (existsSyncFn(candidate)) return candidate
    } catch {
      // Fall through to PATH probing.
    }
  }
  return findExecutable('powershell.exe', env, 'win32', [], existsSyncFn)
}

/**
 * Run one child process to completion with a hard timeout.
 * @param {string} command
 * @param {string[]} args
 * @param {{env?: NodeJS.ProcessEnv, replaceEnv?: boolean, timeoutMs?: number}} [options]
 * @returns {Promise<{code:number|null, stdout:string, stderr:string, timedOut:boolean}>}
 */
export function runCommand(command, args, options = {}) {
  const timeoutMs = options.timeoutMs ?? 10_000
  const env = options.replaceEnv
    ? { ...(options.env ?? {}) }
    : { ...process.env, ...(options.env ?? {}) }
  return new Promise((resolve) => {
    let settled = false
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let child
    try {
      child = spawn(command, args, {
        env,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      resolve({ code: null, stdout, stderr: String(error?.message ?? error), timedOut: false })
      return
    }

    const finish = (code) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve({ code, stdout, stderr, timedOut })
    }
    const timer = setTimeout(() => {
      timedOut = true
      killChildTree(child)
      finish(null)
    }, timeoutMs)
    timer.unref?.()

    child.stdout?.on('data', (chunk) => {
      if (stdout.length < 8192) stdout += String(chunk)
    })
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < 8192) stderr += String(chunk)
    })
    child.on('error', (error) => {
      stderr += String(error?.message ?? error)
      finish(null)
    })
    child.on('close', (code) => finish(code))
  })
}

/**
 * Terminate a timed-out helper together with its descendants. `child.kill()`
 * only signals the direct child; Windows PowerShell launches conhost/child
 * processes that would otherwise keep running after a toast timeout.
 * @param {import('node:child_process').ChildProcess} child
 */
function killChildTree(child) {
  const pid = typeof child?.pid === 'number' ? child.pid : undefined
  try {
    if (process.platform === 'win32' && pid !== undefined) {
      const systemRoot = process.env.SystemRoot ?? process.env.windir
      const taskkill = systemRoot ? join(systemRoot, 'System32', 'taskkill.exe') : 'taskkill'
      spawnSync(taskkill, ['/pid', String(pid), '/T', '/F'], {
        windowsHide: true,
        timeout: 2_000,
        env: minimalChildEnv('win32'),
      })
      return
    }
    child.kill('SIGKILL')
  } catch {
    // The child may already be gone; the caller's settled guard is authoritative.
  }
}

/**
 * Build the AppleScript source for one macOS notification.
 * @param {string} title
 * @param {string} body
 * @param {boolean} [sound] - play the standard notification sound (action alerts).
 * @returns {string}
 */
export function buildAppleScript(title, body, sound = false) {
  const suffix = sound ? ' sound name "Glass"' : ''
  return `display notification "${escapeAppleScript(body)}" with title "${escapeAppleScript(title)}"${suffix}`
}

/** @param {string} value */
export function escapeAppleScript(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, ' ')
}

/**
 * Create the notifier used by the observer.
 * @param {object} options
 * @param {any} options.config - normalized plugin config.
 * @param {(level:string, message:string, data?:unknown) => void} [options.log]
 * @param {(event:string, data?:unknown) => void} [options.fileLog]
 * @param {NodeJS.Platform} [options.platform]
 * @param {NodeJS.ProcessEnv} [options.env]
 * @param {string} [options.channelOverride] - effective channel already probed by the caller.
 * @param {string} [options.linuxIconPath] - optional icon path for notify-send/gjs.
 * @param {(command:string, args:string[], options?:any) => Promise<any>} [options.run]
 * @param {Function} [options.spawn] - interactive child-process factory (tests).
 * @param {Function} [options.openUrl] - click-target opener (tests).
 * @param {'notify-send'|'gjs'|'plain'} [options.linuxClickMode] - override Linux action mode (tests).
 * @param {string} [options.linuxNotifySend] - override the notify-send path (tests).
 * @param {string} [options.linuxGjs] - override the gjs path (tests).
 * @param {boolean} [options.notifySendActions] - override `notify-send -A` detection (tests).
 * @param {boolean} [options.daemonActions] - override notification-daemon actions detection (tests).
 * @param {{kind:string, command?:string}} [options.macHelper] - override macOS helper (tests).
 * @param {number} [options.actionStartGraceMs] - time before a waiting Linux helper counts as delivered.
 * @param {number} [options.maxActiveWaiters] - bound on concurrent Linux action listeners (default 64).
 * @param {string} [options.windowsPowerShell] - override the PowerShell executable path (tests).
 * @param {string} [options.windowsAppId] - registered AUMID to brand the toast (undefined keeps the PowerShell identity).
 * @param {string} [options.windowsIconPath] - .ico used for the registry identity.
 * @param {string} [options.windowsImagePath] - raster image used as toast banner artwork.
 * @param {number} [options.maxQueued] - bounded dispatch queue length (default 20).
 * @returns {{channel:string, clickMode:string, clickable:boolean, dispatch:Function, dispose:Function}}
 */
export function createNotifier(options) {
  const config = options.config
  const platform = options.platform ?? process.platform
  const channel = options.channelOverride ?? resolveChannel(config.channel, platform)
  const env = options.env ?? process.env
  const spawnFn = options.spawn ?? spawn
  const linuxIconPath =
    options.linuxIconPath !== undefined
      ? options.linuxIconPath
      : existsSync(LINUX_ICON)
        ? LINUX_ICON
        : ''
  const log = options.log ?? (() => {})
  const fileLog = options.fileLog ?? (() => {})
  const run = options.run ?? runCommand
  const appName =
    typeof config.titlePrefix === 'string' && config.titlePrefix.trim() !== ''
      ? config.titlePrefix.trim()
      : 'DSH'
  // A caller-supplied runner means the platform helper is simulated (tests or
  // embedding); otherwise a Windows channel without PowerShell degrades to
  // logging instead of spawning a bare command that cannot exist.
  const windowsPowerShell =
    typeof options.windowsPowerShell === 'string'
      ? options.windowsPowerShell
      : channel === 'windows'
        ? resolveWindowsPowerShell(env) ?? (typeof options.run === 'function' ? 'powershell.exe' : undefined)
        : undefined

  // Static Windows identity pieces. The click URL and action label are read
  // from the live config on every dispatch so settings-page edits apply without
  // a remount.
  const windowsIdentity = {
    ...(options.windowsAppId ? { DSH_NOTIFY_AUMID: options.windowsAppId } : {}),
    ...(options.windowsImagePath ?? options.windowsIconPath
      ? { DSH_NOTIFY_ICON: options.windowsImagePath ?? options.windowsIconPath }
      : {}),
  }

  const macHelper =
    channel === 'macos'
      ? resolveMacOSNotificationHelper(env, {
          helper: options.macHelper,
          extraDirs: options.extraDirs,
          appDirs: options.macAppDirs,
          existsSync: options.existsSync,
        })
      : { kind: 'none', clickable: false }

  let linuxHelpers = {}
  let linuxClickMode = 'plain'
  if (channel === 'linux') {
    linuxHelpers = resolveLinuxNotificationHelpers(env, {
      extraDirs: options.extraDirs,
      existsSync: options.existsSync,
    })
    if (typeof options.linuxNotifySend === 'string') linuxHelpers.notifySend = options.linuxNotifySend
    if (typeof options.linuxGjs === 'string') linuxHelpers.gjs = options.linuxGjs
    linuxClickMode =
      options.linuxClickMode ??
      (platform === 'linux'
        ? resolveLinuxClickMode(env, {
            extraDirs: options.extraDirs,
            existsSync: options.existsSync,
            spawnSyncFn: options.spawnSyncFn,
            notifySendActions: options.notifySendActions,
            daemonActions: options.daemonActions,
          })
        : 'plain')
  }
  const notifySendCommand = linuxHelpers.notifySend ?? 'notify-send'
  const gjsCommand =
    options.linuxGjs ?? linuxHelpers.gjs ?? (linuxClickMode === 'gjs' ? 'gjs' : undefined)

  const clickMode =
    channel === 'windows'
      ? 'windows-protocol'
      : channel === 'macos'
        ? macHelper.kind === 'terminal-notifier'
          ? 'terminal-notifier'
          : macHelper.kind === 'osascript'
            ? 'osascript'
            : 'none'
        : channel === 'linux'
          ? linuxClickMode
          : 'none'
  const clickable =
    clickMode === 'windows-protocol' ||
    clickMode === 'terminal-notifier' ||
    clickMode === 'notify-send' ||
    clickMode === 'gjs'

  /** @returns {string} the live, validated click target ('' disables the action). */
  function clickTarget() {
    const raw = typeof config.clickUrl === 'string' ? config.clickUrl.trim() : ''
    return raw !== '' && isOpenableUrl(raw) ? raw : ''
  }

  // Interactive Linux action helpers wait in the background for a click.
  // Keep a bounded map so a long-running host cannot accumulate unbounded
  // helper processes when notifications are never dismissed.
  const activeChildren = new Map()
  const retiredChildren = new WeakSet()
  const maxActiveWaiters =
    Number.isFinite(options.maxActiveWaiters) && options.maxActiveWaiters > 0
      ? Math.floor(options.maxActiveWaiters)
      : 64
  let disposed = false
  let macFallbackWarned = false


  /**
   * Open a click target through the platform's URL opener. Never throws into
   * the notification path.
   * @param {string} target
   * @param {{title:string, body:string}} logNotification
   */
  async function openClickTarget(target, logNotification) {
    if (!isOpenableUrl(target)) return
    if (typeof options.openUrl === 'function') {
      try {
        await options.openUrl(target, { channel, platform, logNotification })
        fileLog('notification.opened', { ...logNotification, channel, target })
      } catch (error) {
        fileLog('notification.open.failed', {
          ...logNotification,
          channel,
          target,
          detail: String(error?.message ?? error).slice(0, 500),
        })
      }
      return
    }
    const openers = resolveOpenCommands(target, platform, env, {
      extraDirs: options.extraDirs,
      existsSync: options.existsSync,
    })
    if (openers.length === 0) {
      log('warn', `no platform opener is available for notification click target ${target}`)
      fileLog('notification.open.failed', { ...logNotification, channel, target, reason: 'no-opener' })
      return
    }
    let last = { command: '', exitCode: null, detail: '' }
    for (const opener of openers) {
      const result = await run(opener.command, opener.args, {
        env: minimalChildEnv(platform, {}, env),
        replaceEnv: true,
        timeoutMs: 5_000,
      })
      const detail = (result.code === 0 ? result.stdout : result.stderr || result.stdout).trim().slice(0, 500)
      if (result.code === 0) {
        fileLog('notification.opened', { ...logNotification, channel, target, detail })
        return
      }
      last = { command: opener.command, exitCode: result.code, detail }
    }
    log('warn', `could not open notification click target (exit ${String(last.exitCode)}): ${last.detail}`)
    fileLog('notification.open.failed', {
      ...logNotification,
      channel,
      target,
      command: last.command,
      exitCode: last.exitCode,
      detail: last.detail,
    })
  }

  /**
   * Run one interactive Linux action helper. `notify-send -A` and the GJS
   * fallback share the same contract: stay alive until the action or
   * dismissal, print `default` on a default-action click, and exit 0. The
   * dispatch promise resolves after a short startup grace so a waiting
   * notification never blocks the queue.
   * @param {string} command
   * @param {string[]} args
   * @param {Record<string,string>} extraEnv
   * @param {'NOTIFY_SEND_ACTION'|'GJS_ACTION'} mode
   * @param {string} target
   * @param {{title:string, body:string}} logNotification
   * @param {string} phase
   * @returns {Promise<any>}
   */
  function dispatchLinuxInteractiveAction(command, args, extraEnv, mode, target, logNotification, phase) {
    const graceMs = Number.isFinite(options.actionStartGraceMs)
      ? Math.max(0, Math.trunc(options.actionStartGraceMs))
      : 200
    return new Promise((resolve) => {
      let child
      try {
        child = spawnFn(command, args, {
          env: minimalChildEnv(platform, extraEnv, env),
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        })
      } catch (error) {
        const detail = String(error?.message ?? error)
        fileLog('notification.failed', { ...logNotification, channel, mode, detail })
        resolve({ ok: false, channel, mode, detail })
        return
      }
      if (activeChildren.size >= maxActiveWaiters) {
        let victim = null
        for (const [candidate, meta] of activeChildren) {
          if (meta.phase !== 'approval' && meta.phase !== 'question') {
            victim = candidate
            break
          }
        }
        if (!victim) victim = activeChildren.keys().next().value
        if (victim) {
          const meta = activeChildren.get(victim)
          activeChildren.delete(victim)
          retiredChildren.add(victim)
          try {
            victim.kill?.()
          } catch {
            // Best effort: the helper may already have exited.
          }
          fileLog('notification.waiter.retired', {
            channel,
            mode: meta?.mode,
            phase: meta?.phase,
            reason: 'waiter-cap',
          })
        }
      }
      activeChildren.set(child, { phase, mode })
      let settled = false
      let sentLogged = false
      let stdout = ''
      let stderr = ''
      let graceTimer
      const markSent = (detail) => {
        if (sentLogged) return
        sentLogged = true
        fileLog('notification.sent', {
          ...logNotification,
          channel,
          mode,
          clickable: true,
          detail,
        })
      }
      const settle = (result) => {
        if (settled) return
        settled = true
        if (graceTimer) clearTimeout(graceTimer)
        resolve(result)
      }

      child.stdout?.on('data', (chunk) => {
        if (stdout.length < 8192) stdout += String(chunk)
      })
      child.stderr?.on('data', (chunk) => {
        if (stderr.length < 8192) stderr += String(chunk)
      })
      child.on('error', (error) => {
        activeChildren.delete(child)
        const detail = String(error?.message ?? error)
        fileLog('notification.failed', { ...logNotification, channel, mode, detail })
        settle({ ok: false, channel, mode, detail })
      })
      child.on('close', (code) => {
        activeChildren.delete(child)
        if (retiredChildren.has(child)) {
          retiredChildren.delete(child)
          if (!settled) {
            settle({ ok: true, channel, mode, clickable: false, detail: 'retired (waiter cap)' })
          }
          return
        }
        const selected = stdout.trim()
        const detail = (stderr.trim() || stdout.trim()).slice(0, 1000)
        if (code === 0) markSent(detail || 'closed')
        if (selected === 'default') {
          fileLog('notification.action', {
            ...logNotification,
            channel,
            mode,
            action: selected,
          })
          if (!disposed) void openClickTarget(target, logNotification)
        } else if (code === 0) {
          fileLog('notification.closed', { ...logNotification, channel, mode })
        } else {
          fileLog('notification.failed', {
            ...logNotification,
            channel,
            mode,
            exitCode: code,
            detail,
          })
          log('warn', `linux action notification failed (exit ${String(code)}): ${detail}`)
        }
        if (!settled) {
          if (code === 0) {
            settle({
              ok: true,
              channel,
              mode,
              clickable: true,
              detail: selected || detail || 'closed',
            })
          } else {
            settle({
              ok: false,
              channel,
              mode,
              detail: detail || `exit ${String(code)}`,
            })
          }
        }
      })

      graceTimer = setTimeout(() => {
        if (settled) return
        markSent('waiting for action')
        settle({ ok: true, channel, mode, clickable: true, detail: 'waiting for action' })
      }, graceMs)
      graceTimer.unref?.()
    })
  }

  /**
   * @param {{title:string, body:string}} notification
   * @param {string} phase - notification phase, used for the queue and timeout policy.
   * @param {{title:string, body:string}} [logNotification] - full copy persisted to the debug log.
   * @returns {Promise<{ok:boolean, channel:string, detail?:string}>}
   */
  async function dispatchNow(notification, phase, logNotification = notification) {
    if (disposed) return { ok: false, channel, detail: 'disposed' }
    // NUL cannot be represented in argv or environment variables; strip it
    // before handing model/session text to any platform helper.
    notification = {
      ...notification,
      title: String(notification.title ?? '').replace(/\u0000/g, ' '),
      body: String(notification.body ?? '').replace(/\u0000/g, ' '),
    }
    const action = phase === 'approval' || phase === 'question'
    const sound = action && config.actionSound !== false
    try {
      const target = clickTarget()
      switch (channel) {
        case 'none':
          fileLog('notification.suppressed', { title: logNotification.title })
          return { ok: true, channel, detail: 'suppressed' }
        case 'log':
          log('info', `[notify/log] ${notification.title} :: ${notification.body}`)
          fileLog('notification.log', logNotification)
          return { ok: true, channel, detail: 'logged' }
        case 'windows': {
          const powershell = windowsPowerShell
          if (!powershell) {
            log('warn', 'no powershell.exe found; falling back to log notification')
            log('info', `[notify/log] ${notification.title} :: ${notification.body}`)
            fileLog('notification.log', logNotification)
            fileLog('notification.fallback-log', { ...logNotification, reason: 'no-powershell' })
            return { ok: true, channel: 'log', detail: 'logged-fallback' }
          }
          // Read clickUrl/locale at dispatch time: both are volatile settings.
          const clickEnv = target
            ? { DSH_NOTIFY_LAUNCH: target, DSH_NOTIFY_ACTION: messagesFor(config.locale).openApp }
            : {}
          const result = await run(
            powershell,
            ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', TOAST_SCRIPT],
            {
              env: minimalChildEnv(
                platform,
                {
                  DSH_NOTIFY_TITLE: notification.title,
                  DSH_NOTIFY_BODY: notification.body,
                  DSH_NOTIFY_SOUND: sound ? '1' : '0',
                  // Leave headroom inside the progress (6s) / terminal (12s)
                  // helper timeout while the balloon fallback pumps its click loop.
                  DSH_NOTIFY_BALLOON_WAIT_MS: phase === 'step' || phase === 'start' ? '3000' : '5000',
                  ...windowsIdentity,
                  ...clickEnv,
                },
                env,
              ),
              replaceEnv: true,
              // Progress toasts are expendable; a terminal notification may
              // wait longer for the Windows toast stack.
              timeoutMs: phase === 'step' || phase === 'start' ? 6_000 : 12_000,
            },
          )
          const ok = result.code === 0
          const stdout = String(result.stdout ?? '')
          const marker = /(TOAST_OK_LEGACY|TOAST_OK|BALLOON_OK)/.exec(stdout)
          const mode = marker ? marker[1] : 'none'
          const rawDetail = (ok ? stdout : String(result.stderr ?? '') || stdout).trim()
          const detail = result.timedOut ? `timeout: ${rawDetail}` : rawDetail
          fileLog(ok ? 'notification.sent' : 'notification.failed', {
            ...logNotification,
            channel,
            exitCode: result.code,
            timedOut: result.timedOut,
            mode,
            clickable: Boolean(target),
            degraded: mode !== 'TOAST_OK',
            detail: detail.slice(0, 1000),
          })
          if (!ok) log('warn', `windows toast failed (exit ${String(result.code)}): ${detail}`)
          return { ok, channel, detail, mode, clickable: Boolean(target) }
        }
        case 'macos': {
          if (macHelper.kind === 'terminal-notifier' && macHelper.command) {
            const args = buildTerminalNotifierArgs(notification.title, notification.body, {
              sound,
              clickUrl: target,
            })
            const result = await run(macHelper.command, args, {
              env: minimalChildEnv(platform, {}, env),
              replaceEnv: true,
              timeoutMs: 8_000,
            })
            if (result.code === 0) {
              const detail = (result.stdout || result.stderr).trim().slice(0, 1000)
              fileLog('notification.sent', {
                ...logNotification,
                channel,
                mode: 'TERMINAL_NOTIFIER',
                clickable: Boolean(target),
                exitCode: 0,
                detail,
              })
              return { ok: true, channel, mode: 'TERMINAL_NOTIFIER', clickable: Boolean(target), detail }
            }
            const firstDetail = (result.stderr || result.stdout).trim().slice(0, 1000)
            if (macHelper.fallback && macHelper.fallback.command) {
              fileLog('notification.fallback', {
                ...logNotification,
                channel,
                from: 'TERMINAL_NOTIFIER',
                to: 'OSASCRIPT',
                exitCode: result.code,
                timedOut: result.timedOut,
                detail: firstDetail,
              })
              const fallbackResult = await run(macHelper.fallback.command, ['-e', buildAppleScript(notification.title, notification.body, sound)], {
                env: minimalChildEnv(platform, {}, env),
                replaceEnv: true,
                timeoutMs: 8_000,
              })
              const ok = fallbackResult.code === 0
              const detail = (ok ? fallbackResult.stdout : fallbackResult.stderr || fallbackResult.stdout)
                .trim()
                .slice(0, 1000)
              fileLog(ok ? 'notification.sent' : 'notification.failed', {
                ...logNotification,
                channel,
                mode: 'OSASCRIPT_FALLBACK',
                clickable: false,
                degraded: true,
                fallbackFrom: 'terminal-notifier',
                exitCode: fallbackResult.code,
                detail,
              })
              if (!ok) {
                log('warn', `macOS notification fallback failed (exit ${String(fallbackResult.code)}): ${detail}`)
              } else if (!macFallbackWarned) {
                macFallbackWarned = true
                log('warn', `terminal-notifier failed (exit ${String(result.code)}); falling back to non-clickable osascript: ${firstDetail}`)
              }
              return { ok, channel, mode: 'OSASCRIPT_FALLBACK', clickable: false, degraded: true, detail }
            }
            fileLog('notification.failed', {
              ...logNotification,
              channel,
              mode: 'TERMINAL_NOTIFIER',
              clickable: Boolean(target),
              exitCode: result.code,
              timedOut: result.timedOut,
              detail: firstDetail,
            })
            log('warn', `terminal-notifier failed (exit ${String(result.code)}): ${firstDetail}`)
            return { ok: false, channel, mode: 'TERMINAL_NOTIFIER', clickable: Boolean(target), detail: firstDetail }
          }
          const command = macHelper.command ?? 'osascript'
          const result = await run(command, ['-e', buildAppleScript(notification.title, notification.body, sound)], {
            env: minimalChildEnv(platform, {}, env),
            replaceEnv: true,
            timeoutMs: 8_000,
          })
          const ok = result.code === 0
          const detail = (ok ? result.stdout : result.stderr || result.stdout).trim().slice(0, 1000)
          fileLog(ok ? 'notification.sent' : 'notification.failed', {
            ...logNotification,
            channel,
            mode: 'OSASCRIPT',
            clickable: false,
            degraded: Boolean(target),
            exitCode: result.code,
            detail,
          })
          return {
            ok,
            channel,
            mode: 'OSASCRIPT',
            clickable: false,
            degraded: Boolean(target),
            detail,
          }
        }
        case 'linux': {
          if (target && linuxClickMode === 'notify-send') {
            const args = buildNotifySendArgs({
              appName,
              iconPath: linuxIconPath,
              title: notification.title,
              body: notification.body,
              urgency: action ? 'critical' : '',
              actionLabel: messagesFor(config.locale).openApp,
            })
            return await dispatchLinuxInteractiveAction(notifySendCommand, args, {}, 'NOTIFY_SEND_ACTION', target, logNotification, phase)
          }
          if (target && linuxClickMode === 'gjs' && gjsCommand) {
            const extraEnv = {
              DSH_NOTIFY_APP_NAME: appName,
              DSH_NOTIFY_ICON: linuxIconPath,
              DSH_NOTIFY_TITLE: notification.title,
              DSH_NOTIFY_BODY: notification.body,
              DSH_NOTIFY_ACTION: messagesFor(config.locale).openApp,
              DSH_NOTIFY_URGENCY: action ? 'critical' : 'normal',
            }
            return await dispatchLinuxInteractiveAction(gjsCommand, [GJS_NOTIFY_HELPER], extraEnv, 'GJS_ACTION', target, logNotification, phase)
          }
          const args = buildNotifySendArgs({
            appName,
            iconPath: linuxIconPath,
            title: notification.title,
            body: notification.body,
            urgency: action ? 'critical' : '',
            actionLabel: '',
          })
          const result = await run(notifySendCommand, args, {
            env: minimalChildEnv(platform, {}, env),
            replaceEnv: true,
            timeoutMs: 8_000,
          })
          const ok = result.code === 0
          const mode = target ? 'NOTIFY_SEND_PLAIN' : 'NOTIFY_SEND'
          const detail = (ok ? result.stdout : result.stderr || result.stdout).trim().slice(0, 1000)
          fileLog(ok ? 'notification.sent' : 'notification.failed', {
            ...logNotification,
            channel,
            mode,
            clickable: false,
            degraded: Boolean(target),
            exitCode: result.code,
            detail,
          })
          if (!ok) log('warn', `linux notification failed (exit ${String(result.code)}): ${detail}`)
          return { ok, channel, mode, clickable: false, degraded: Boolean(target), detail }
        }
        default:
          return { ok: false, channel, detail: 'unsupported channel' }
      }
    } catch (error) {
      const detail = String(error?.message ?? error)
      log('warn', `notification dispatch failed: ${detail}`)
      fileLog('notification.error', { ...logNotification, channel, detail })
      return { ok: false, channel, detail }
    }
  }

  // Serialize dispatches through a bounded queue: a burst of step
  // notifications must not spawn one PowerShell process per step at the same
  // time, and a long outage must not leave minutes of stale toasts queued.
  // When the queue is full the oldest expendable entry (step/start) is
  // dropped; terminal notifications are never dropped before progress ones.
  const maxQueued =
    Number.isFinite(options.maxQueued) && options.maxQueued > 0 ? Math.floor(options.maxQueued) : 20
  /** @type {Array<{notification:{title:string,body:string}, logNotification:{title:string,body:string}, phase:string, resolve:(result:any)=>void}>} */
  const queue = []
  let pumping = false

  function enqueue(entry) {
    if (queue.length >= maxQueued) {
      // Drop by priority: progress first, then completions, then other
      // terminals. An approval alert is the one a user must act on, so it is
      // discarded only when the queue holds nothing else.
      const expendableIndex = pickDropIndex(queue)
      const dropped = queue.splice(expendableIndex, 1)[0]
      if (dropped) {
        fileLog('notification.dropped', {
          title: dropped.notification.title,
          phase: dropped.phase,
          reason: 'queue-full',
        })
        dropped.resolve({ ok: false, channel, detail: 'dropped (queue full)' })
      }
    }
    queue.push(entry)
    if (!pumping) void pump()
  }

  async function pump() {
    if (pumping) return
    pumping = true
    try {
      while (queue.length > 0) {
        const entry = queue.shift()
        let result
        try {
          result = await dispatchNow(entry.notification, entry.phase, entry.logNotification)
        } catch (error) {
          const detail = String(error?.message ?? error)
          log('warn', `notification dispatch failed: ${detail}`)
          fileLog('notification.error', { ...entry.logNotification, channel, detail })
          result = { ok: false, channel, detail }
        }
        entry.resolve(result)
      }
    } finally {
      pumping = false
    }
  }

  /**
   * Queue one notification; the returned promise resolves with its dispatch
   * result (or a `dropped` result when the queue discarded it).
   * @param {{title:string, body:string}} notification
   * @param {{phase?:string, logNotification?:{title:string, body:string}}} [meta]
   */
  async function dispatch(notification, meta = {}) {
    // Master switch (defense in depth): the observer already skips its work,
    // but a caller that dispatches directly must not bypass `enabled: false`.
    if (config.enabled === false) {
      fileLog('notification.suppressed', {
        title: (meta.logNotification ?? notification).title,
        reason: 'disabled',
      })
      return { ok: true, channel, detail: 'disabled' }
    }
    if (disposed) {
      fileLog('notification.suppressed', {
        title: (meta.logNotification ?? notification).title,
        reason: 'disposed',
      })
      return { ok: false, channel, detail: 'disposed' }
    }
    return await new Promise((resolve) => {
      enqueue({
        notification,
        logNotification: meta.logNotification ?? notification,
        phase: meta.phase ?? 'unknown',
        resolve,
      })
    })
  }

  /** Terminate interactive Linux action helpers on unload. */
  function dispose() {
    disposed = true
    while (queue.length > 0) {
      const entry = queue.shift()
      fileLog('notification.dropped', {
        title: entry.notification.title,
        phase: entry.phase,
        reason: 'disposed',
      })
      entry.resolve({ ok: false, channel, detail: 'disposed' })
    }
    for (const child of activeChildren.keys()) {
      try {
        child.kill?.()
      } catch {
        // Best effort: the helper may already have exited.
      }
    }
    activeChildren.clear()
  }

  return { channel, clickMode, clickable, dispatch, dispose }
}

/**
 * Pick the next queue entry to drop. Progress toasts are expendable, then
 * completions, then any notification that does not need user action; approval
 * and question alerts are the last resort because the user has to act on them.
 * @param {Array<{phase:string}>} queue
 * @returns {number}
 */
function pickDropIndex(queue) {
  const progress = queue.findIndex((item) => item.phase === 'step' || item.phase === 'start')
  if (progress >= 0) return progress
  const completion = queue.findIndex((item) => item.phase === 'complete')
  if (completion >= 0) return completion
  const actionless = queue.findIndex((item) => item.phase !== 'approval' && item.phase !== 'question')
  return actionless >= 0 ? actionless : 0
}
