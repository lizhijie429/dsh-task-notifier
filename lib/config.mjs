/**
 * Configuration defaults and normalization for the task-notifier plugin.
 *
 * The plugin is loaded from a cordis patch entry, so `raw` is whatever the
 * `config:` block in `cordis.patch.yml` contains (possibly undefined). This
 * module merges it over the defaults with strict, defensive coercion: invalid
 * values never throw during plugin mount (a broken patch must not prevent the
 * kernel from booting), they fall back to the documented default.
 *
 * @module dsh-task-notifier/config
 */

import { LOCALES } from './i18n.mjs'

/** Hard safety stop for continuation prompts, enforced by both config and observer. */
export const HARD_CONTINUE_LIMIT = 50

/**
 * Failure codes that count as a transient network or model-request failure.
 *
 * Aligned with DSH 0.3.0-rc.4: the built-in retry policy's default transient
 * codes (`DEFAULT_RETRYABLE_CODES` in `@deepseek-ai/dsh-llm` `retry-policy`)
 * are EMPTY_RESPONSE, INVALID_TOOL_ARGUMENTS, RATE_LIMIT, SERVER, TIMEOUT and
 * TRANSPORT. `MALFORMED_RESPONSE`, `STREAM_CLOSED` and `PI_AI_ERROR` are not
 * part of that budget, so 0.13.0 stopped continuing them by default; a user
 * can still add them to `autoContinue.retryableCodes`. `QUOTA`, `AUTH`,
 * `CONTENT_REFUSED` and `CONTEXT_WINDOW_EXCEEDED` are deliberately absent:
 * they need the user (or a different prompt), not another request.
 * Unclassified provider HTTP statuses surface as `HTTP_<status>` and are
 * handled separately by `isRetryableHttpCode` (`lib/format.mjs`).
 */
export const DEFAULT_RETRYABLE_CODES = Object.freeze([
  'EMPTY_RESPONSE',
  'INVALID_TOOL_ARGUMENTS',
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
])

/**
 * Default lists of earlier releases. Persisted settings
 * (`state/user-settings.json` or a hand-written profile patch) still carry
 * them; a list equal to one of these sets is recognized as "an old default"
 * and upgraded on load, while any other explicit list is respected as-is.
 * `LEGACY_RETRYABLE_CODES` is the pre-0.9.1 list (many names never matched a
 * DSH code); `LEGACY_0_9_1_RETRYABLE_CODES` is the 0.9.1/0.10 baseline that
 * already used the 0.2.2 taxonomy but predates DSH 0.3's
 * `INVALID_TOOL_ARGUMENTS`; `LEGACY_0_12_RETRYABLE_CODES` is the 0.11/0.12
 * list that still continued MALFORMED_RESPONSE, STREAM_CLOSED and
 * PI_AI_ERROR.
 */
export const LEGACY_RETRYABLE_CODES = Object.freeze([
  'EMPTY_RESPONSE',
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
  'PI_AI_ERROR',
  'AI_ERROR',
  'PROVIDER',
  'MODEL',
  'OVERLOADED',
  'NETWORK',
  'CONNECTION',
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'SOCKET',
])

/** The 0.9.1 default list, superseded by DSH 0.3's `INVALID_TOOL_ARGUMENTS`. */
export const LEGACY_0_9_1_RETRYABLE_CODES = Object.freeze([
  'EMPTY_RESPONSE',
  'MALFORMED_RESPONSE',
  'STREAM_CLOSED',
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
  'PI_AI_ERROR',
])

/** The 0.11/0.12 default list, superseded by the six-code DSH 0.3 budget. */
export const LEGACY_0_12_RETRYABLE_CODES = Object.freeze([
  'EMPTY_RESPONSE',
  'INVALID_TOOL_ARGUMENTS',
  'MALFORMED_RESPONSE',
  'STREAM_CLOSED',
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
  'PI_AI_ERROR',
])

/** Supported operating-system notification channels. */
export const CHANNELS = Object.freeze(['auto', 'windows', 'macos', 'linux', 'log', 'none'])

/**
 * @typedef {object} AutoContinueConfig
 * @property {boolean} enabled - send a continuation prompt after an exhausted retry budget.
 * @property {string} message - the prompt text re-submitted to the agent.
 * @property {number} maxAttempts - consecutive auto-continuations allowed without a successful turn.
 * @property {number} cooldownMs - minimum spacing between two auto-continuations.
 * @property {boolean} requireRetryExhausted - only continue when the failure followed exhausted retries.
 * @property {boolean} respectProviderRetryAfter - wait at least `providerRetryAfterMs` before continuing.
 * @property {string[]} retryableCodes - failure codes considered transient/retryable.
 */

/**
 * @typedef {object} TaskNotifierConfig
 * @property {boolean} enabled - master switch; false keeps the plugin mounted but silent.
 * @property {boolean} showInSettings - expose this plugin in the DSH Settings dialog navigation.
 * @property {boolean} notifyOnStart
 * @property {boolean} notifyOnComplete
 * @property {boolean} notifyOnError
 * @property {boolean} notifyOnAbort
 * @property {boolean} notifyOnStep
 * @property {boolean} notifySubagents
 * @property {boolean} notifyOnApproval - notify when an approval prompt is pending for the user.
 * @property {number} approvalGraceMs - suppress auto-decided approvals answered within this window.
 * @property {boolean} notifyOnQuestion - notify when a tool call is waiting for a user answer (ask_user_question / plan review).
 * @property {number} questionGraceMs - suppress questions answered within this window.
 * @property {'auto'|'zh'|'en'} locale - requested notification locale (`auto` follows the host).
 * @property {number} reminderMs - repeat unanswered approval/question alerts at this interval (0 disables).
 * @property {number} reminderMax - maximum reminders per pending approval/question.
 * @property {boolean} actionSound - play an audible alert for approval/question notifications.
 * @property {string} clickUrl - protocol/URL opened when a notification is clicked on any supported platform (empty disables).
 * @property {boolean} titleSessionLabel - append a short session label to the notification title.
 * @property {boolean} privacyMode - hide sensitive details from OS notifications (logs keep the full copy).
 * @property {string} channel
 * @property {string} titlePrefix
 * @property {string} windowsAppId
 * @property {string} windowsAppName
 * @property {number} maxBodyChars
 * @property {boolean} includePreview - include the model-output preview in notifications.
 * @property {string|false} logFile
 * @property {AutoContinueConfig} autoContinue
 */

const DEFAULT_AUTO_CONTINUE = Object.freeze({
  enabled: true,
  message: '继续',
  maxAttempts: 3,
  cooldownMs: 5000,
  requireRetryExhausted: true,
  respectProviderRetryAfter: true,
  retryableCodes: DEFAULT_RETRYABLE_CODES,
})

/**
 * Produce a mutable deep copy of a normalized config.
 *
 * The runtime keeps a mutable snapshot so `.volatile()` settings changes can be
 * applied in place (the observer and notifier hold this same object), while the
 * normalized value itself stays frozen for callers that rely on immutability.
 *
 * @param {Readonly<TaskNotifierConfig>} config
 * @returns {TaskNotifierConfig}
 */
export function cloneConfig(config) {
  return JSON.parse(JSON.stringify(config))
}

/**
 * Unwrap a Schemastery `.volatile()` reference (`{ get() }`) into its value.
 *
 * The Loader hands a plugin whose `Config` schema declares volatile fields a
 * config object whose volatile leaves are live references. Normalization needs
 * plain JSON-shaped values, so references are read once at the point of use;
 * plain values pass through unchanged.
 *
 * @param {unknown} value
 * @returns {unknown}
 */
export function unwrapVolatile(value) {
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') {
    return value.get()
  }
  return value
}

/** Recursively unwrap volatile references in a config-shaped value. */
export function unwrapConfig(value) {
  if (Array.isArray(value)) return value.map((item) => unwrapConfig(item))
  if (value !== null && typeof value === 'object') {
    if (typeof value.get === 'function') return unwrapConfig(value.get())
    const output = {}
    for (const [key, item] of Object.entries(value)) output[key] = unwrapConfig(item)
    return output
  }
  return value
}

/**
 * Build the default configuration for one user state directory.
 * @param {string} stateDir - absolute user state directory (used for the default log path).
 * @returns {Readonly<TaskNotifierConfig>}
 */
export function defaultConfig(stateDir) {
  return deepFreeze({
    enabled: true,
    showInSettings: true,
    notifyOnStart: false,
    notifyOnComplete: true,
    notifyOnError: true,
    notifyOnAbort: false,
    notifyOnStep: false,
    notifySubagents: false,
    notifyOnApproval: true,
    approvalGraceMs: 1000,
    notifyOnQuestion: true,
    questionGraceMs: 1000,
    locale: 'zh',
    reminderMs: 60_000,
    reminderMax: 5,
    actionSound: true,
    clickUrl: 'dsh://open',
    titleSessionLabel: true,
    privacyMode: false,
    channel: 'auto',
    titlePrefix: 'DSH',
    windowsAppId: 'DSH.TaskNotifier',
    windowsAppName: 'DSH',
    maxBodyChars: 240,
    includePreview: false,
    logFile: joinPath(stateDir, 'task-notifier.log'),
    autoContinue: { ...DEFAULT_AUTO_CONTINUE, retryableCodes: [...DEFAULT_RETRYABLE_CODES] },
  })
}

/**
 * Merge a raw patch `config:` block over the defaults.
 *
 * Unknown keys are ignored on purpose: patch files are user-editable and a
 * typo must not prevent the rest of the profile from booting.
 *
 * @param {unknown} raw - raw config from the loader.
 * @param {string} stateDir - absolute user state directory for default paths.
 * @returns {{config: TaskNotifierConfig, warnings: string[]}}
 */
export function normalizeConfig(raw, stateDir) {
  const defaults = defaultConfig(stateDir)
  const warnings = []
  const rawPlain = unwrapConfig(raw)
  const input = isPlainObject(rawPlain) ? rawPlain : {}
  if (raw !== undefined && !isPlainObject(rawPlain)) {
    warnings.push('config must be a mapping; using defaults')
  }

  const configuredLocale = enumeration(input.locale, LOCALES, defaults.locale, 'locale', warnings)
  const config = {
    enabled: bool(input.enabled, defaults.enabled, 'enabled', warnings),
    showInSettings: bool(input.showInSettings, defaults.showInSettings, 'showInSettings', warnings),
    notifyOnStart: bool(input.notifyOnStart, defaults.notifyOnStart, 'notifyOnStart', warnings),
    notifyOnComplete: bool(input.notifyOnComplete, defaults.notifyOnComplete, 'notifyOnComplete', warnings),
    notifyOnError: bool(input.notifyOnError, defaults.notifyOnError, 'notifyOnError', warnings),
    notifyOnAbort: bool(input.notifyOnAbort, defaults.notifyOnAbort, 'notifyOnAbort', warnings),
    notifyOnStep: bool(input.notifyOnStep, defaults.notifyOnStep, 'notifyOnStep', warnings),
    notifySubagents: bool(input.notifySubagents, defaults.notifySubagents, 'notifySubagents', warnings),
    notifyOnApproval: bool(input.notifyOnApproval, defaults.notifyOnApproval, 'notifyOnApproval', warnings),
    approvalGraceMs: integer(
      input.approvalGraceMs,
      defaults.approvalGraceMs,
      0,
      60_000,
      'approvalGraceMs',
      warnings,
    ),
    notifyOnQuestion: bool(input.notifyOnQuestion, defaults.notifyOnQuestion, 'notifyOnQuestion', warnings),
    questionGraceMs: integer(
      input.questionGraceMs,
      defaults.questionGraceMs,
      0,
      60_000,
      'questionGraceMs',
      warnings,
    ),
    // Keep the configured value (`auto` included): `auto` is resolved only
    // where copy is chosen, so saving settings never rewrites it to `zh`/`en`.
    locale: configuredLocale,
    reminderMs: integer(input.reminderMs, defaults.reminderMs, 0, 3_600_000, 'reminderMs', warnings),
    reminderMax: integer(input.reminderMax, defaults.reminderMax, 0, 10, 'reminderMax', warnings),
    actionSound: bool(input.actionSound, defaults.actionSound, 'actionSound', warnings),
    clickUrl: clickUrlValue(input.clickUrl, defaults.clickUrl, warnings),
    titleSessionLabel: bool(input.titleSessionLabel, defaults.titleSessionLabel, 'titleSessionLabel', warnings),
    privacyMode: bool(input.privacyMode, defaults.privacyMode, 'privacyMode', warnings),
    channel: enumeration(input.channel, CHANNELS, defaults.channel, 'channel', warnings),
    titlePrefix: titlePrefixValue(input.titlePrefix, defaults.titlePrefix, warnings),
    windowsAppId: text(input.windowsAppId, defaults.windowsAppId, 'windowsAppId', warnings),
    windowsAppName: text(input.windowsAppName, defaults.windowsAppName, 'windowsAppName', warnings),
    maxBodyChars: integer(input.maxBodyChars, defaults.maxBodyChars, 60, 2000, 'maxBodyChars', warnings),
    includePreview: bool(input.includePreview, defaults.includePreview, 'includePreview', warnings),
    logFile: logFileValue(input.logFile, defaults.logFile, warnings, stateDir),
    autoContinue: normalizeAutoContinue(input.autoContinue, defaults.autoContinue, warnings),
  }
  warnUnknownKeys(input, KNOWN_TOP_LEVEL_KEYS, '', warnings)

  return { config: deepFreeze(config), warnings }
}

/** Top-level config keys this plugin understands. */
const KNOWN_TOP_LEVEL_KEYS = [
  'enabled',
  'showInSettings',
  'notifyOnStart',
  'notifyOnComplete',
  'notifyOnError',
  'notifyOnAbort',
  'notifyOnStep',
  'notifySubagents',
  'notifyOnApproval',
  'approvalGraceMs',
  'notifyOnQuestion',
  'questionGraceMs',
  'locale',
  'reminderMs',
  'reminderMax',
  'actionSound',
  'clickUrl',
  'titleSessionLabel',
  'privacyMode',
  'channel',
  'titlePrefix',
  'windowsAppId',
  'windowsAppName',
  'maxBodyChars',
  'includePreview',
  'logFile',
  'autoContinue',
]

/** Keys of the nested `autoContinue` mapping. */
const KNOWN_AUTO_CONTINUE_KEYS = [
  'enabled',
  'message',
  'maxAttempts',
  'cooldownMs',
  'requireRetryExhausted',
  'respectProviderRetryAfter',
  'retryableCodes',
]

/**
 * Report config keys the plugin does not read instead of silently ignoring a
 * typo in a hand-written patch.
 * @param {Record<string,unknown>} input
 * @param {readonly string[]} known
 * @param {string} prefix
 * @param {string[]} warnings
 */
function warnUnknownKeys(input, known, prefix, warnings) {
  for (const key of Object.keys(input)) {
    if (!known.includes(key)) warnings.push(`unknown config key ${prefix}${key} ignored`)
  }
}

/**
 * @param {unknown} raw
 * @param {Readonly<AutoContinueConfig>} defaults
 * @param {string[]} warnings
 * @returns {AutoContinueConfig}
 */
function normalizeAutoContinue(raw, defaults, warnings) {
  const input = isPlainObject(raw) ? raw : {}
  if (raw !== undefined && !isPlainObject(raw)) warnings.push('autoContinue must be a mapping; using defaults')
  warnUnknownKeys(input, KNOWN_AUTO_CONTINUE_KEYS, 'autoContinue.', warnings)

  return {
    enabled: bool(input.enabled, defaults.enabled, 'autoContinue.enabled', warnings),
    message: text(input.message, defaults.message, 'autoContinue.message', warnings),
    maxAttempts: integer(input.maxAttempts, defaults.maxAttempts, 1, HARD_CONTINUE_LIMIT, 'autoContinue.maxAttempts', warnings),
    cooldownMs: integer(input.cooldownMs, defaults.cooldownMs, 0, 600_000, 'autoContinue.cooldownMs', warnings),
    requireRetryExhausted: bool(
      input.requireRetryExhausted,
      defaults.requireRetryExhausted,
      'autoContinue.requireRetryExhausted',
      warnings,
    ),
    respectProviderRetryAfter: bool(
      input.respectProviderRetryAfter,
      defaults.respectProviderRetryAfter,
      'autoContinue.respectProviderRetryAfter',
      warnings,
    ),
    retryableCodes: migrateRetryableCodes(
      stringList(input.retryableCodes, defaults.retryableCodes, 'autoContinue.retryableCodes', warnings),
      warnings,
    ),
  }
}

/**
 * Title prefixes are rendered in every notification title; cap them so a long
 * value cannot crowd out the status text on Windows toasts.
 * @param {unknown} value @param {string} fallback @param {string[]} warnings
 */
function titlePrefixValue(value, fallback, warnings) {
  const prefix = text(value, fallback, 'titlePrefix', warnings)
  if (prefix.length <= 60) return prefix
  warnings.push('titlePrefix is limited to 60 characters; truncated')
  return prefix.slice(0, 60)
}

/** @param {unknown} value @param {boolean} fallback @param {string} key @param {string[]} warnings */
function bool(value, fallback, key, warnings) {
  if (value === undefined) return fallback
  if (typeof value === 'boolean') return value
  warnings.push(`${key} must be a boolean; using ${String(fallback)}`)
  return fallback
}

/** @param {unknown} value @param {number} fallback @param {number} min @param {number} max @param {string} key @param {string[]} warnings */
function integer(value, fallback, min, max, key, warnings) {
  if (value === undefined) return fallback
  const parsed = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof parsed === 'number' && Number.isFinite(parsed)) {
    const rounded = Math.trunc(parsed)
    if (rounded >= min && rounded <= max) return rounded
    warnings.push(`${key} must be between ${min} and ${max}; using ${fallback}`)
    return fallback
  }
  warnings.push(`${key} must be an integer; using ${fallback}`)
  return fallback
}

/**
 * Validate the notification click target. Only protocols a notification may safely
 * hand to the OS are accepted: DSH's own `dsh:` scheme and ordinary web URLs.
 * `false`/empty disables the click action.
 * @param {unknown} value @param {string} fallback @param {string[]} warnings
 * @returns {string}
 */
function clickUrlValue(value, fallback, warnings) {
  if (value === undefined) return fallback
  if (value === false || value === null || value === '') return ''
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return ''
    try {
      const url = new URL(trimmed)
      if (url.protocol === 'dsh:' || url.protocol === 'http:' || url.protocol === 'https:') return trimmed
    } catch {
      // Fall through to the warning below.
    }
    warnings.push('clickUrl must be an absolute dsh://, http:// or https:// URL (or false); using the default')
    return fallback
  }
  warnings.push('clickUrl must be a string or false; using the default')
  return fallback
}

/** @param {unknown} value @param {string} fallback @param {string} key @param {string[]} warnings */
function text(value, fallback, key, warnings) {
  if (value === undefined) return fallback
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  warnings.push(`${key} must be a non-empty string; using ${JSON.stringify(fallback)}`)
  return fallback
}

/** @param {unknown} value @param {readonly string[]} allowed @param {string} fallback @param {string} key @param {string[]} warnings */
function enumeration(value, allowed, fallback, key, warnings) {
  if (value === undefined) return fallback
  if (typeof value === 'string' && allowed.includes(value)) return value
  warnings.push(`${key} must be one of ${allowed.join(', ')}; using ${fallback}`)
  return fallback
}

/** @param {unknown} value @param {string|false} fallback @param {string[]} warnings @param {string} stateDir */
function logFileValue(value, fallback, warnings, stateDir) {
  if (value === undefined) return fallback
  if (value === false || value === null) {
    if (value === null) warnings.push('logFile must be a non-empty string or false; using the default path')
    return false
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const trimmed = value.trim()
    // A relative path must not resolve against the Host process cwd: on Windows
    // that is usually the install directory under Program Files, which is not
    // writable and would silently disable the debug log. Join without node:path
    // so a Windows-style state dir keeps backslashes on every platform.
    if (/^([A-Za-z]:[\\/]|\\\\|\/)/.test(trimmed)) return trimmed
    return joinPath(stateDir, ...trimmed.split(/[\\/]+/).filter((segment) => segment !== ''))
  }
  warnings.push('logFile must be a non-empty string or false; using the default path')
  return fallback
}

/** @param {unknown} value @param {readonly string[]} fallback @param {string} key @param {string[]} warnings */
function stringList(value, fallback, key, warnings) {
  if (value === undefined) return [...fallback]
  const source = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : undefined
  if (source === undefined) {
    warnings.push(`${key} must be a list of strings; using defaults`)
    return [...fallback]
  }
  const cleaned = []
  for (const item of source) {
    if (typeof item !== 'string') continue
    const trimmed = item.trim().toUpperCase()
    if (trimmed !== '' && !cleaned.includes(trimmed)) cleaned.push(trimmed)
  }
  if (cleaned.length === 0) {
    warnings.push(`${key} contains no usable codes; using defaults`)
    return [...fallback]
  }
  return cleaned
}

/**
 * Upgrade an earlier release's default code list on load, so an installation whose
 * sidecar (or patch) still carries it gains the current DSH codes without the
 * user having to reset their settings. A customized list is never rewritten.
 * @param {string[]} codes
 * @param {string[]} warnings
 * @returns {string[]}
 */
function migrateRetryableCodes(codes, warnings) {
  const legacy = [
    { label: 'pre-0.9.1', codes: LEGACY_RETRYABLE_CODES },
    { label: '0.9.1', codes: LEGACY_0_9_1_RETRYABLE_CODES },
    { label: '0.12.0', codes: LEGACY_0_12_RETRYABLE_CODES },
  ].find((entry) => sameCodeSet(codes, entry.codes))
  if (legacy === undefined) return codes
  warnings.push(
    `autoContinue.retryableCodes used the ${legacy.label} defaults; applying the DSH 0.3.0 defaults`,
  )
  return [...DEFAULT_RETRYABLE_CODES]
}

/** @param {readonly string[]} left @param {readonly string[]} right */
function sameCodeSet(left, right) {
  if (left.length !== right.length) return false
  return right.every((code) => left.includes(code))
}

/** @param {string} dir @param {...string} parts */
function joinPath(dir, ...parts) {
  if (!dir) return parts.join('/')
  const base = dir.replace(/[\\/]+$/, '')
  const separator = base.includes('\\') && !base.includes('/') ? '\\' : '/'
  return [base, ...parts].join(separator)
}

/** @param {unknown} value */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** @template T @param {T} value @returns {Readonly<T>} */
export function deepFreeze(value) {
  if (typeof value !== 'object' || value === null || Object.isFrozen(value)) return value
  for (const child of Object.values(value)) deepFreeze(child)
  return Object.freeze(value)
}
