/**
 * One-time migration of the retired GUI settings sidecar into the profile config.
 *
 * Up to 0.12 the graphical settings page stored its overrides in
 * `$DSH_HOME/task-notifier/user-settings.json` and the Host merged them over the
 * profile patch on every read. DSH 0.3 owns settings persistence through
 * `ConfigEditor` + the volatile config chain, so the sidecar is now only a
 * migration source:
 *
 * - the runtime config comes from the profile/patch entry alone (no merge);
 * - on mount, a sidecar is copied into the plugin's profile config once,
 *   through `configEditor.edit(entry, …)`;
 * - a successful migration renames the file to `user-settings.json.migrated`;
 * - a failed migration keeps the file and logs a warning, but the profile
 *   config stays authoritative (the sidecar is never merged at runtime again).
 *
 * Only the JSON-shaped config is read; there are no credentials in it.
 *
 * @module dsh-task-notifier/settings-migration
 */

import fs from 'node:fs'
import path from 'node:path'

const LEGACY_FILENAME = 'user-settings.json'
const MIGRATED_FILENAME = 'user-settings.json.migrated'

/**
 * Absolute path of the retired GUI settings sidecar.
 * @param {string} stateDir - user-level state directory (see `./state-dir.mjs`).
 * @returns {string}
 */
export function userSettingsPath(stateDir) {
  return path.join(stateDir, LEGACY_FILENAME)
}

/**
 * Absolute path a migrated sidecar is renamed to.
 * @param {string} stateDir
 * @returns {string}
 */
export function migratedSettingsPath(stateDir) {
  return path.join(stateDir, MIGRATED_FILENAME)
}

/**
 * Whether a sidecar is present at all.
 * @param {string} stateDir
 * @returns {boolean}
 */
export function hasUserSettings(stateDir) {
  try {
    return fs.statSync(userSettingsPath(stateDir)).isFile()
  } catch {
    return false
  }
}

/**
 * Read the sidecar. A missing file returns `undefined` (nothing to migrate); a
 * malformed one is reported through `warn` and also returns `undefined`, so the
 * file is left in place for the user to inspect instead of being renamed.
 * @param {string} stateDir
 * @param {(message: string) => void} [warn]
 * @returns {Record<string, unknown>|undefined}
 */
export function readUserSettings(stateDir, warn = () => {}) {
  const file = userSettingsPath(stateDir)
  let raw
  try {
    raw = fs.readFileSync(file, 'utf8')
  } catch (error) {
    if (error?.code !== 'ENOENT') warn(`could not read legacy user settings at ${file}: ${String(error?.message ?? error)}`)
    return undefined
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (error) {
    warn(`legacy user settings at ${file} are not valid JSON; leaving the file in place: ${String(error?.message ?? error)}`)
    return undefined
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    warn(`legacy user settings at ${file} must be a JSON object; leaving the file in place`)
    return undefined
  }
  return parsed
}

/**
 * Rename the sidecar out of the way so a later mount does not migrate twice.
 * @param {string} stateDir
 * @returns {string} the renamed path
 */
export function markUserSettingsMigrated(stateDir) {
  const source = userSettingsPath(stateDir)
  const target = migratedSettingsPath(stateDir)
  try {
    fs.rmSync(target, { force: true })
    fs.renameSync(source, target)
  } catch (error) {
    throw new Error(`could not rename ${source} to ${target}: ${String(error?.message ?? error)}`, { cause: error })
  }
  return target
}

/**
 * Copy a legacy sidecar into the plugin's profile config exactly once.
 *
 * The caller must pass an editor and loader entry; without both the migration
 * is skipped and the sidecar is kept, but the runtime never falls back to it.
 *
 * @param {object} options
 * @param {string} options.stateDir - user-level state directory holding the sidecar.
 * @param {{edit?: (entry: unknown, change: (current: Record<string, unknown>) => Record<string, unknown>) => Promise<void>}|undefined} [options.editor] - `configEditor` service.
 * @param {unknown} [options.entry] - the plugin's Loader entry (`ctx.fiber.entry`).
 * @param {(message: string) => void} [options.warn]
 * @param {(message: string) => void} [options.log]
 * @param {(event: string, data?: unknown) => void} [options.fileLog]
 * @returns {Promise<'none'|'skipped'|'migrated'|'failed'>}
 */
export async function migrateUserSettings(options) {
  const {
    stateDir,
    editor,
    entry,
    warn = () => {},
    log = () => {},
    fileLog = () => {},
  } = options
  const file = userSettingsPath(stateDir)
  if (!hasUserSettings(stateDir)) return 'none'
  const sidecar = readUserSettings(stateDir, warn)
  if (sidecar === undefined) {
    fileLog('settings.migration.skipped', { path: file, reason: 'unreadable' })
    return 'skipped'
  }
  const keys = Object.keys(sidecar)
  if (typeof editor?.edit !== 'function' || entry === undefined || entry === null) {
    const reason = typeof editor?.edit === 'function' ? 'no-entry' : 'no-editor'
    warn(
      `legacy user settings at ${file} were not migrated (${reason}); the profile config is authoritative and this file is no longer applied`,
    )
    fileLog('settings.migration.skipped', { path: file, reason, keys })
    return 'skipped'
  }
  try {
    await editor.edit(entry, (current) => ({ ...current, ...sidecar }))
    const migrated = markUserSettingsMigrated(stateDir)
    log(`migrated ${String(keys.length)} saved setting(s) from ${file} into the profile config (kept as ${migrated})`)
    fileLog('settings.migrated', { path: file, migratedTo: migrated, keys })
    return 'migrated'
  } catch (error) {
    warn(
      `could not migrate legacy user settings at ${file}; keeping the file (the profile config stays authoritative): ${String(error?.message ?? error)}`,
    )
    fileLog('settings.migration.failed', { path: file, reason: String(error?.message ?? error) })
    return 'failed'
  }
}
