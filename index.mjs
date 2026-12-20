/**
 * dsh-task-notifier — a DSH Host plugin that:
 *
 * 1. monitors live agent turns (start / steps / end) from the durable
 *    `session/event` feed,
 * 2. reports turn outcomes through OS notifications (Windows toast,
 *    macOS notification center, Linux notify-send), and
 * 3. re-submits a continuation prompt when a turn failed because the model
 *    request retry budget was exhausted (`llm/retry` events reached
 *    `maxRetries` and the loop closed the turn with `reason.kind === 'error'`).
 *
 * The host half has no dependencies beyond Node built-ins (the browser settings
 * half and the vendored Config schema live beside it and are only loaded by the
 * matching DSH subsystems), so it installs from npm without a build step. Mutable
 * state (debug log, plus the retired settings sidecar until it is migrated)
 * lives in the user-level state directory, never inside the package: an update
 * replaces the package directory. Settings persistence itself belongs to DSH's
 * profile config (`ConfigEditor` + the volatile config chain); the sidecar is
 * migrated into the profile once and is never applied at runtime again.
 *
 * @module dsh-task-notifier
 */

import { fileURLToPath } from 'node:url'
import { cloneConfig, normalizeConfig, unwrapConfig } from './lib/config.mjs'
import { createFileLog } from './lib/file-log.mjs'
import { resolveStateDir } from './lib/state-dir.mjs'
import { hasUserSettings, migrateUserSettings } from './lib/settings-migration.mjs'
import { createNotifier, resolveChannel, resolveEffectiveChannel } from './lib/notify.mjs'
import { TaskObserver } from './lib/observer.mjs'
import { registerWindowsAppId, resolveWindowsIconPath, resolveWindowsImagePath } from './lib/win-appid.mjs'

/** Cordis plugin name. */
export const name = 'task-notifier'

/**
 * The live Agent registry is required: Cordis only exposes a service to plugins
 * that inject it. Without this injection `ctx.agents`/`ctx.get('agents')` stay
 * undefined and every continuation is skipped as `agent-gone` (observed
 * 2026-11-04: `agentsAvailable:false` broke auto-continue for all failures).
 */
/** Loader-enforced config schema; the client settings page and the loader use it. */
export { Config } from './lib/schema.mjs'

export const inject = ['agents']

const PLUGIN_DIR = fileURLToPath(new URL('.', import.meta.url))

/**
 * Process-wide mount latch. A profile patch that inserts the same id twice
 * would otherwise mount two observers and emit every notification twice.
 * `Symbol.for` survives module reloads, so a hot-reloaded instance that is
 * applied before the old disposer runs is still rejected.
 */
const MOUNT_KEY = Symbol.for('dsh-task-notifier.mount')

/**
 * Process-wide latch for the one-time settings migration. A successful write
 * triggers a Loader reload (the migrated config contains mount-time fields),
 * which would otherwise start a second migration from the still-present
 * sidecar. `Symbol.for` survives module reloads for the same reason as
 * {@link MOUNT_KEY}.
 */
const MIGRATION_KEY = Symbol.for('dsh-task-notifier.migration')

/**
 * Mount the turn observer.
 * @param {any} ctx - Cordis context of the profile/host plugin tree.
 * @param {unknown} rawConfig - the `config:` block of the loader entry.
 */
export function apply(ctx, rawConfig) {
  const logger = resolveLogger(ctx)
  const log = (level, message) => {
    try {
      const method = logger && typeof logger[level] === 'function' ? logger[level] : logger?.info
      method?.call(logger, `[task-notifier] ${message}`)
    } catch {
      // Logging is best effort; the observer must keep working.
    }
  }

  if (globalThis[MOUNT_KEY] !== undefined) {
    log('warn', 'another task-notifier instance is already mounted in this process; skipping the duplicate mount')
    return
  }

  // The debug log (and the retired settings sidecar until it is migrated) must
  // survive `pnpm`/`npm` updating the package, so they live under the DSH home
  // instead of the installed plugin directory. Settings themselves belong to
  // the DSH profile config.
  const stateDir = resolveStateDir()
  const baseRaw = unwrapConfig(rawConfig)
  const { config: normalizedConfig, warnings } = normalizeConfig(
    baseRaw,
    stateDir,
  )
  // The settings service edits `.volatile()` fields without remounting the
  // plugin. Keep one mutable snapshot that the file log, notifier and observer
  // all share, and refresh it in place on loader/volatile-update (which a
  // settings-form save also emits).
  const config = cloneConfig(normalizedConfig)
  const fileLog = createFileLog({ config, logger: { warn: (message) => log('warn', message) } })
  for (const warning of warnings) {
    log('warn', `config: ${warning}`)
    fileLog('config.warning', { warning })
  }

  // Brand Windows toasts as DSH instead of "Windows PowerShell": register an
  // AUMID under HKCU (best effort) and pass it to the toast helper. When the
  // registration fails the helper keeps PowerShell's registered identity, so a
  // notification still appears, just with the generic name/icon. Registration
  // failures must never break the plugin mount.
  const windowsIconPath = resolveWindowsIconPath(PLUGIN_DIR)
  const windowsImagePath = resolveWindowsImagePath(PLUGIN_DIR)
  const requestedChannel = resolveChannel(config.channel, process.platform)
  const effectiveChannel = resolveEffectiveChannel(config.channel, process.platform)
  if (effectiveChannel !== requestedChannel) {
    log(
      'warn',
      `notification channel "${requestedChannel}" is unavailable on this machine; falling back to "${effectiveChannel}" (install the OS helper or set channel explicitly)`,
    )
    fileLog('channel.fallback', { requested: requestedChannel, effective: effectiveChannel })
  }
  const windowsChannel = effectiveChannel === 'windows'
  const windowsRegistration = (() => {
    if (!windowsChannel) return { ok: false, skipped: 'channel' }
    try {
      return registerWindowsAppId({
        appId: config.windowsAppId,
        displayName: config.windowsAppName,
        iconPath: windowsIconPath,
        log,
        fileLog,
      })
    } catch (error) {
      log('warn', `Windows notification identity registration threw: ${String(error?.message ?? error)}`)
      fileLog('windows-appid.error', { reason: String(error?.message ?? error) })
      return { ok: false, detail: String(error?.message ?? error) }
    }
  })()

  const notifier = createNotifier({
    config,
    log,
    fileLog,
    channelOverride: effectiveChannel,
    windowsAppId: windowsRegistration.ok ? config.windowsAppId : undefined,
    windowsIconPath,
    windowsImagePath,
  })
  const clickConfigured = typeof config.clickUrl === 'string' && config.clickUrl !== ''
  if (clickConfigured && effectiveChannel === 'macos' && notifier.clickMode !== 'terminal-notifier') {
    log(
      'warn',
      'macOS click-to-open requires terminal-notifier (install it with "brew install terminal-notifier"); falling back to non-clickable osascript notifications',
    )
    fileLog('click.unavailable', { channel: effectiveChannel, mode: notifier.clickMode, reason: 'terminal-notifier-missing' })
  } else if (clickConfigured && effectiveChannel === 'linux' && notifier.clickMode === 'plain') {
    log(
      'warn',
      'Linux click-to-open needs notify-send >= 0.8 (with -A) or gjs plus a notification daemon that supports actions; falling back to non-clickable notify-send',
    )
    fileLog('click.unavailable', { channel: effectiveChannel, mode: notifier.clickMode, reason: 'no-action-helper' })
  }

  const agentRegistry = {
    get: (sessionId) => {
      try {
        return (ctx.agents ?? ctx.get?.('agents'))?.get?.(sessionId)
      } catch {
        return undefined
      }
    },
  }
  const agentsAvailable = (() => {
    try {
      return Boolean(ctx.agents ?? ctx.get?.('agents'))
    } catch {
      return false
    }
  })()

  const observer = new TaskObserver({ config, log, fileLog, notifier, agents: agentRegistry })

  // `.volatile()` Config fields are committed into the
  // running entry without a remount; refresh the shared snapshot so the
  // observer and notifier read the new values on their next event. Mount-scoped
  // decisions (channel probe, Windows AUMID registration, the log file handle)
  // intentionally keep the values chosen at mount.
  const reloadVolatileConfig = () => {
    try {
      const next = normalizeConfig(unwrapConfig(rawConfig), stateDir)
      Object.assign(config, cloneConfig(next.config))
      for (const warning of next.warnings) {
        log('warn', `config: ${warning}`)
        fileLog('config.warning', { warning })
      }
      fileLog('config.volatile-update', { config: sanitizedConfig(config) })
      log(
        'info',
        `config updated live (enabled=${String(config.enabled)}, reminderMs=${config.reminderMs}, reminderMax=${config.reminderMax})`,
      )
    } catch (error) {
      const message = String(error?.message ?? error)
      log('warn', `config.volatile-update failed: ${message}`)
      fileLog('config.volatile-update.error', { reason: message })
    }
  }
  if (typeof ctx.on === 'function') {
    const registerVolatileConfig = () => {
      const off = ctx.on('loader/volatile-update', reloadVolatileConfig)
      return () => {
        try {
          off?.()
        } catch {
          // Disposal is best effort; the loader owns the listener lifecycle.
        }
      }
    }
    if (typeof ctx.effect === 'function') {
      ctx.effect(registerVolatileConfig, 'task-notifier: volatile config')
    } else {
      registerVolatileConfig()
    }
  }

  // One-time migration of the pre-0.13 GUI settings sidecar. DSH 0.3 owns
  // settings persistence (ConfigEditor + volatile config), so the sidecar is
  // only copied into the profile config; from then on the profile config —
  // never the sidecar — is what this plugin reads. The write is deferred one
  // macrotask because `configEditor.edit()` requires the plugin's fiber to be
  // ACTIVE, which happens after `apply()` returns.
  if (hasUserSettings(stateDir) && globalThis[MIGRATION_KEY] !== true) {
    const runMigration = () => {
      let timer
      globalThis[MIGRATION_KEY] = true
      const release = () => {
        if (globalThis[MIGRATION_KEY] === true) delete globalThis[MIGRATION_KEY]
      }
      const migrate = () => {
        void migrateUserSettings({
          stateDir,
          editor: safeService(ctx, 'configEditor'),
          entry: ctx.fiber?.entry,
          warn: (message) => log('warn', message),
          log: (message) => log('info', message),
          fileLog,
        }).finally(release)
      }
      timer = setTimeout(migrate, 0)
      if (typeof timer?.unref === 'function') timer.unref()
      return () => {
        clearTimeout(timer)
        release()
      }
    }
    try {
      if (typeof ctx.effect === 'function') {
        ctx.effect(runMigration, 'task-notifier: settings migration')
      } else {
        runMigration()
      }
    } catch (error) {
      log('warn', `settings migration could not be scheduled: ${String(error?.message ?? error)}`)
    }
  }

  if (config.enabled === false) {
    log('info', 'plugin disabled by config (enabled=false): notifications and auto-continue are skipped')
    fileLog('plugin.disabled', { section: 'mount', config: sanitizedConfig(config) })
  }

  fileLog('plugin.mounted', {
    pid: process.pid,
    node: process.version,
    platform: process.platform,
    stateDir,
    channel: notifier.channel,
    channelRequested: requestedChannel,
    channelFallback: effectiveChannel !== requestedChannel,
    click: {
      target: clickConfigured ? config.clickUrl : null,
      mode: notifier.clickMode,
      clickable: notifier.clickable,
    },
    enabled: config.enabled,
    warnings: warnings.slice(),
    agentsAvailable,
    windows: {
      appId: config.windowsAppId,
      registered: windowsRegistration.ok,
      ...(windowsRegistration.skipped ? { skipped: windowsRegistration.skipped } : {}),
      ...(windowsRegistration.detail ? { detail: String(windowsRegistration.detail).slice(0, 300) } : {}),
      iconPath: windowsIconPath ?? null,
      imagePath: windowsImagePath ?? null,
    },
    config: sanitizedConfig(config),
  })
  log(
    'info',
    `mounted (enabled=${String(config.enabled)}, channel=${notifier.channel}, autoContinue=${
      config.enabled !== false && config.autoContinue.enabled ? `on/${config.autoContinue.maxAttempts}` : 'off'
    })`,
  )

  const mountToken = {}
  globalThis[MOUNT_KEY] = mountToken

  try {
    ctx.effect(() => {
      const offSession = ctx.on('session/event', (session, event) => {
        try {
          observer.onSessionEvent(session, event)
        } catch (error) {
          log('warn', `session event handler failed: ${String(error?.message ?? error)}`)
          fileLog('observer.error', { event: event?.type, reason: String(error?.message ?? error) })
        }
      })
      const offStatus = ctx.on('agent/status', (payload) => {
        try {
          fileLog('agent.status', {
            sessionId: payload?.agent?.id,
            status: payload?.status,
          })
          observer.onAgentStatus(payload)
        } catch (error) {
          log('warn', `agent status handler failed: ${String(error?.message ?? error)}`)
        }
      })
      const offDisposed = ctx.on('session/disposed', (session) => {
        try {
          observer.onSessionDisposed(session)
        } catch (error) {
          log('warn', `session disposal handler failed: ${String(error?.message ?? error)}`)
        }
      })
      return () => {
        offSession?.()
        offStatus?.()
        offDisposed?.()
        observer.dispose()
        notifier.dispose?.()
        fileLog('plugin.unmounted', { pid: process.pid })
        // Buffered JSONL lines must land before the process may drop the plugin.
        fileLog.flush?.()
        if (globalThis[MOUNT_KEY] === mountToken) delete globalThis[MOUNT_KEY]
      }
    }, 'task-notifier.lifecycle()')
  } catch (error) {
    // A failed registration must not leave the process-wide latch behind.
    if (globalThis[MOUNT_KEY] === mountToken) delete globalThis[MOUNT_KEY]
    throw error
  }
}

/**
 * Resolve a named Cordis logger, falling back to the console.
 * @param {any} ctx
 * @returns {any}
 */
function resolveLogger(ctx) {
  try {
    if (typeof ctx?.logger === 'function') {
      const named = ctx.logger('task-notifier')
      if (named && typeof named.info === 'function') return named
    }
    if (ctx?.logger && typeof ctx.logger.info === 'function') return ctx.logger
  } catch {
    // Fall through to console.
  }
  return console
}

/**
 * Read an optional Cordis service without letting a missing/injected-away
 * service break the mount.
 * @param {any} ctx
 * @param {string} name
 * @returns {any}
 */
function safeService(ctx, name) {
  try {
    return ctx?.get?.(name)
  } catch {
    return undefined
  }
}

/**
 * Keep the mount log readable and free of secrets.
 * @param {any} config
 */
function sanitizedConfig(config) {
  return {
    enabled: config.enabled,
    notifyOnStart: config.notifyOnStart,
    notifyOnComplete: config.notifyOnComplete,
    notifyOnError: config.notifyOnError,
    notifyOnAbort: config.notifyOnAbort,
    notifyOnStep: config.notifyOnStep,
    notifySubagents: config.notifySubagents,
    notifyOnApproval: config.notifyOnApproval,
    approvalGraceMs: config.approvalGraceMs,
    notifyOnQuestion: config.notifyOnQuestion,
    questionGraceMs: config.questionGraceMs,
    locale: config.locale,
    reminderMs: config.reminderMs,
    reminderMax: config.reminderMax,
    actionSound: config.actionSound,
    clickUrl: config.clickUrl,
    titleSessionLabel: config.titleSessionLabel,
    privacyMode: config.privacyMode,
    channel: config.channel,
    titlePrefix: config.titlePrefix,
    windowsAppId: config.windowsAppId,
    windowsAppName: config.windowsAppName,
    maxBodyChars: config.maxBodyChars,
    includePreview: config.includePreview,
    logFile: config.logFile,
    autoContinue: {
      ...config.autoContinue,
    },
  }
}
