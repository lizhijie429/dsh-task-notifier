import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeConfig, defaultConfig } from '../lib/config.mjs'
import { Config } from '../lib/schema.mjs'

test('defaults are enabled and use the documented continuation prompt', () => {
  const { config, warnings } = normalizeConfig(undefined, 'C:\\plugins\\dsh-task-notifier')
  assert.deepEqual(warnings, [])
  assert.equal(config.notifyOnComplete, true)
  assert.equal(config.notifyOnError, true)
  assert.equal(config.notifyOnAbort, false)
  assert.equal(config.enabled, true, 'the master switch is on by default')
  assert.equal(config.channel, 'auto')
  assert.equal(config.windowsAppId, 'DSH.TaskNotifier')
  assert.equal(config.windowsAppName, 'DSH')
  assert.equal(config.autoContinue.enabled, true)
  assert.equal(config.autoContinue.message, '继续')
  assert.equal(config.autoContinue.maxAttempts, 3)
  assert.ok(config.logFile.endsWith('task-notifier.log'))
})

test('patch config overrides defaults without losing sibling fields', () => {
  const { config, warnings } = normalizeConfig(
    {
      channel: 'windows',
      notifyOnAbort: true,
      autoContinue: { message: '请继续完成未完成的任务', maxAttempts: 1 },
    },
    '/plugins/dsh-task-notifier',
  )
  assert.deepEqual(warnings, [])
  assert.equal(config.channel, 'windows')
  assert.equal(config.notifyOnAbort, true)
  assert.equal(config.autoContinue.message, '请继续完成未完成的任务')
  assert.equal(config.autoContinue.maxAttempts, 1)
  // Unspecified nested fields keep their defaults.
  assert.equal(config.autoContinue.cooldownMs, 5000)
  assert.equal(config.autoContinue.requireRetryExhausted, true, 'only exhausted retry budgets continue by default')
  assert.equal(config.notifyOnApproval, true, 'pending approvals are notified by default')
  assert.equal(config.approvalGraceMs, 1000)
  assert.equal(config.notifyOnQuestion, true, 'pending user questions are notified by default')
  assert.equal(config.questionGraceMs, 1000)
})

test('approval notification settings normalize and fall back', () => {
  const custom = normalizeConfig({ notifyOnApproval: false, approvalGraceMs: 5000 }, '/p')
  assert.equal(custom.config.notifyOnApproval, false)
  assert.equal(custom.config.approvalGraceMs, 5000)

  const invalid = normalizeConfig({ notifyOnApproval: 'yes', approvalGraceMs: -1 }, '/p')
  assert.equal(invalid.config.notifyOnApproval, true)
  assert.equal(invalid.config.approvalGraceMs, 1000)
  assert.ok(invalid.warnings.some((warning) => warning.includes('notifyOnApproval')))
  assert.ok(invalid.warnings.some((warning) => warning.includes('approvalGraceMs')))
})

test('user-question notification settings normalize and fall back', () => {
  const custom = normalizeConfig({ notifyOnQuestion: false, questionGraceMs: 2500 }, '/p')
  assert.equal(custom.config.notifyOnQuestion, false)
  assert.equal(custom.config.questionGraceMs, 2500)

  const invalid = normalizeConfig({ notifyOnQuestion: 'yes', questionGraceMs: 120_000 }, '/p')
  assert.equal(invalid.config.notifyOnQuestion, true)
  assert.equal(invalid.config.questionGraceMs, 1000)
  assert.ok(invalid.warnings.some((warning) => warning.includes('notifyOnQuestion')))
  assert.ok(invalid.warnings.some((warning) => warning.includes('questionGraceMs')))
})

test('invalid values fall back to defaults and report warnings', () => {
  const { config, warnings } = normalizeConfig(
    {
      channel: 'carrier-pigeon',
      notifyOnComplete: 'yes',
      maxBodyChars: 10,
      autoContinue: { maxAttempts: -1, retryableCodes: [] },
      logFile: false,
    },
    '/plugins/dsh-task-notifier',
  )
  assert.equal(config.channel, 'auto')
  assert.equal(config.notifyOnComplete, true)
  assert.equal(config.maxBodyChars, 240, 'below-minimum value is clamped back to the default')
  assert.equal(config.autoContinue.maxAttempts, 3)
  assert.deepEqual(config.autoContinue.retryableCodes, [
    'EMPTY_RESPONSE',
    'INVALID_TOOL_ARGUMENTS',
    'RATE_LIMIT',
    'SERVER',
    'TIMEOUT',
    'TRANSPORT',
  ])
  assert.equal(config.logFile, false)
  assert.ok(warnings.length >= 4)
})

test('retryable code lists accept comma-separated strings and normalize case', () => {
  const { config } = normalizeConfig({ autoContinue: { retryableCodes: 'server, timeout' } }, '/p')
  assert.deepEqual(config.autoContinue.retryableCodes, ['SERVER', 'TIMEOUT'])
})

// The list 0.9.0 persisted into `state/user-settings.json` and hand-written
// profile patches; the DSH codes it names were replaced by the 0.2.2 taxonomy.
const LEGACY_DEFAULT_CODES = [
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
]

test('the pre-0.9.1 default code list is upgraded on load', () => {
  const { config, warnings } = normalizeConfig(
    { autoContinue: { retryableCodes: [...LEGACY_DEFAULT_CODES].reverse() } },
    '/p',
  )
  assert.deepEqual(config.autoContinue.retryableCodes, [
    'EMPTY_RESPONSE',
    'INVALID_TOOL_ARGUMENTS',
    'RATE_LIMIT',
    'SERVER',
    'TIMEOUT',
    'TRANSPORT',
  ])
  assert.ok(warnings.some((warning) => warning.includes('pre-0.9.1')))
})

// The list 0.9.1 persisted; DSH 0.3 added INVALID_TOOL_ARGUMENTS as a default
// transient code, so the 0.9.1 default is upgraded too.
const LEGACY_0_9_1_CODES = [
  'EMPTY_RESPONSE',
  'MALFORMED_RESPONSE',
  'STREAM_CLOSED',
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
  'PI_AI_ERROR',
]

test('the 0.9.1 default code list is upgraded on load', () => {
  const { config, warnings } = normalizeConfig(
    { autoContinue: { retryableCodes: [...LEGACY_0_9_1_CODES].reverse() } },
    '/p',
  )
  assert.deepEqual(config.autoContinue.retryableCodes, [
    'EMPTY_RESPONSE',
    'INVALID_TOOL_ARGUMENTS',
    'RATE_LIMIT',
    'SERVER',
    'TIMEOUT',
    'TRANSPORT',
  ])
  assert.ok(warnings.some((warning) => warning.includes('the 0.9.1 defaults')))
})

// The list 0.11/0.12 persisted; 0.13.0 narrowed the default set to the six
// codes DSH 0.3 retries by default.
const LEGACY_0_12_CODES = [
  'EMPTY_RESPONSE',
  'INVALID_TOOL_ARGUMENTS',
  'MALFORMED_RESPONSE',
  'STREAM_CLOSED',
  'RATE_LIMIT',
  'SERVER',
  'TIMEOUT',
  'TRANSPORT',
  'PI_AI_ERROR',
]

test('the 0.12 default code list is upgraded to the DSH 0.3 default set on load', () => {
  const { config, warnings } = normalizeConfig(
    { autoContinue: { retryableCodes: [...LEGACY_0_12_CODES].reverse() } },
    '/p',
  )
  assert.deepEqual(config.autoContinue.retryableCodes, [
    'EMPTY_RESPONSE',
    'INVALID_TOOL_ARGUMENTS',
    'RATE_LIMIT',
    'SERVER',
    'TIMEOUT',
    'TRANSPORT',
  ])
  assert.ok(warnings.some((warning) => warning.includes('the 0.12.0 defaults')))
})

test('a customized code list is respected as-is', () => {
  const { config, warnings } = normalizeConfig(
    { autoContinue: { retryableCodes: ['stream_closed', 'server'] } },
    '/p',
  )
  assert.deepEqual(config.autoContinue.retryableCodes, ['STREAM_CLOSED', 'SERVER'])
  assert.deepEqual(warnings, [])
})

test('normalized config is frozen', () => {
  const { config } = normalizeConfig(undefined, '/p')
  assert.ok(Object.isFrozen(config))
  assert.ok(Object.isFrozen(config.autoContinue))
  assert.ok(Object.isFrozen(config.autoContinue.retryableCodes))
})

test('defaultConfig keeps the platform separator of the supplied state directory', () => {
  const windows = defaultConfig('C:\\Users\\me\\.dsh\\task-notifier')
  const posix = defaultConfig('/home/me/.dsh/task-notifier')
  assert.equal(windows.logFile, 'C:\\Users\\me\\.dsh\\task-notifier\\task-notifier.log')
  assert.equal(posix.logFile, '/home/me/.dsh/task-notifier/task-notifier.log')
})

test('privacy and provider-retry defaults are safe', () => {
  const { config } = normalizeConfig(undefined, '/p')
  assert.equal(config.includePreview, false)
  assert.equal(config.autoContinue.respectProviderRetryAfter, true)
})

test('autoContinue.maxAttempts uses the same lower bound as the Loader schema', () => {
  const { config, warnings } = normalizeConfig({ autoContinue: { maxAttempts: 0 } }, '/p')
  assert.equal(config.autoContinue.maxAttempts, 3)
  assert.ok(warnings.some(message => message.includes('autoContinue.maxAttempts')))
})
test('a comma-separated retryableCodes string survives schema and normalization', () => {
  const parsed = Config({ autoContinue: { retryableCodes: 'TIMEOUT, SERVER' } })
  const { config, warnings } = normalizeConfig(parsed, '/p')
  assert.deepEqual(config.autoContinue.retryableCodes, ['TIMEOUT', 'SERVER'])
  assert.deepEqual(warnings, [])
})
test('maxAttempts accepts the documented hard limit of 50', () => {
  const { config, warnings } = normalizeConfig({ autoContinue: { maxAttempts: 50 } }, '/p')
  assert.deepEqual(warnings, [])
  assert.equal(config.autoContinue.maxAttempts, 50)
})

test('relative logFile resolves against the state directory', () => {
  const windows = normalizeConfig({ logFile: 'state/custom.log' }, 'C:\\plugins\\task-notifier')
  assert.deepEqual(windows.warnings, [])
  assert.equal(windows.config.logFile, 'C:\\plugins\\task-notifier\\state\\custom.log')
  const posix = normalizeConfig({ logFile: 'state/custom.log' }, '/plugins/task-notifier')
  assert.equal(posix.config.logFile, '/plugins/task-notifier/state/custom.log')
  const nested = normalizeConfig({ logFile: 'logs\\nested\\x.jsonl' }, '/plugins/task-notifier')
  assert.equal(nested.config.logFile, '/plugins/task-notifier/logs/nested/x.jsonl')
  const absolute = normalizeConfig({ logFile: '/var/log/x.jsonl' }, '/plugins/task-notifier')
  assert.equal(absolute.config.logFile, '/var/log/x.jsonl')
})

test('null logFile disables logging with a warning', () => {
  const { config, warnings } = normalizeConfig({ logFile: null }, '/p')
  assert.equal(config.logFile, false)
  assert.ok(warnings.some((warning) => warning.includes('logFile')))
})

test('unknown config keys produce warnings', () => {
  const { config, warnings } = normalizeConfig({ notifyOnComplet: true, autoContinue: { maxAtempts: 5 } }, '/p')
  assert.equal(config.notifyOnComplete, true)
  assert.ok(warnings.some((warning) => warning.includes('notifyOnComplet')))
  assert.ok(warnings.some((warning) => warning.includes('maxAtempts')))
})

test('titlePrefix is capped at 60 characters', () => {
  const { config, warnings } = normalizeConfig({ titlePrefix: 'x'.repeat(80) }, '/p')
  assert.equal(config.titlePrefix.length, 60)
  assert.ok(warnings.some((warning) => warning.includes('titlePrefix')))
})

test('friendliness defaults: locale, reminders and click target', () => {
  const { config } = normalizeConfig(undefined, '/p')
  assert.equal(config.locale, 'zh')
  assert.equal(config.reminderMs, 60_000)
  assert.equal(config.reminderMax, 5)
  assert.equal(config.actionSound, true)
  assert.equal(config.clickUrl, 'dsh://open')
  assert.equal(config.titleSessionLabel, true)
  assert.equal(config.privacyMode, false)
})

test('locale, reminder and click target normalize defensively', () => {
  const custom = normalizeConfig(
    { locale: 'en', reminderMs: 0, reminderMax: 2, actionSound: false, clickUrl: 'https://dsh.example/session/1' },
    '/p',
  )
  assert.deepEqual(custom.warnings, [])
  assert.equal(custom.config.locale, 'en')
  assert.equal(custom.config.reminderMs, 0, '0 disables reminders')
  assert.equal(custom.config.reminderMax, 2)
  assert.equal(custom.config.actionSound, false)
  assert.equal(custom.config.clickUrl, 'https://dsh.example/session/1')

  const disabled = normalizeConfig({ clickUrl: false }, '/p')
  assert.equal(disabled.config.clickUrl, '')

  const invalid = normalizeConfig({ locale: 'fr', reminderMs: -1, clickUrl: 'file:///etc/passwd' }, '/p')
  assert.equal(invalid.config.locale, 'zh', 'unknown locale falls back to the default')
  assert.equal(invalid.config.reminderMs, 60_000)
  assert.equal(invalid.config.clickUrl, 'dsh://open')
  assert.ok(invalid.warnings.some((warning) => warning.includes('locale')))
  assert.ok(invalid.warnings.some((warning) => warning.includes('reminderMs')))
  assert.ok(invalid.warnings.some((warning) => warning.includes('clickUrl')))

  const auto = normalizeConfig({ locale: 'auto' }, '/p')
  assert.equal(auto.config.locale, 'auto', 'normalization keeps auto so a settings save cannot pin a language')

  assert.equal(normalizeConfig({ titleSessionLabel: false }, '/p').config.titleSessionLabel, false)
  const badTitle = normalizeConfig({ titleSessionLabel: 'yes' }, '/p')
  assert.equal(badTitle.config.titleSessionLabel, true)
  assert.ok(badTitle.warnings.some((warning) => warning.includes('titleSessionLabel')))
  assert.equal(normalizeConfig({ privacyMode: true }, '/p').config.privacyMode, true)
})
