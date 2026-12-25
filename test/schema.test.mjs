import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Config } from '../lib/schema.mjs'
import { cloneConfig, normalizeConfig, unwrapVolatile } from '../lib/config.mjs'

test('config schema accepts an empty config and documents volatile fields', () => {
  assert.doesNotThrow(() => Config({}))
  // Volatile fields parse to runtime references; the schema's job here is to
  // validate the raw profile config before apply() normalizes it.
  assert.doesNotThrow(() => Config({ remindOnStart: true }))
})

test('config schema accepts clickUrl: false and nested auto-continue fields', () => {
  assert.doesNotThrow(() => Config({ clickUrl: false, autoContinue: { enabled: false, maxAttempts: 5 } }))
  assert.doesNotThrow(() => Config({ autoContinue: { retryableCodes: ['TRANSPORT'] } }))
  assert.doesNotThrow(() => Config({ autoContinue: { retryableCodes: 'TIMEOUT, SERVER' } }))
})

test('config schema defaults use the DSH 0.3 retryable codes', () => {
  const parsed = Config({})
  const codes = unwrapVolatile(parsed.autoContinue?.retryableCodes) ?? parsed.autoContinue?.retryableCodes
  assert.deepEqual(codes, [
    'EMPTY_RESPONSE',
    'INVALID_TOOL_ARGUMENTS',
    'RATE_LIMIT',
    'SERVER',
    'TIMEOUT',
    'TRANSPORT',
  ])
})

test('strict continuation and the master switch are the defaults', () => {
  const parsed = Config({})
  const auto = parsed.autoContinue ?? {}
  assert.equal(unwrapVolatile(auto.requireRetryExhausted) ?? auto.requireRetryExhausted, true)
  assert.equal(unwrapVolatile(parsed.enabled) ?? parsed.enabled, true)
  assert.equal(unwrapVolatile(parsed.showInSettings) ?? parsed.showInSettings, true)
})

/** Collect every field path whose nearest schema node is volatile. */
function volatilePaths(schema, path = []) {
  const paths = []
  if (schema.meta?.volatile === true) paths.push(path.join('.'))
  for (const [key, child] of Object.entries(schema.dict ?? {})) {
    paths.push(...volatilePaths(child, [...path, key]))
  }
  return paths
}

test('the settings form ships volatile fields only, and mount-time options are ordinary', () => {
  const volatile = new Set(volatilePaths(Config))
  // Edited through the ConfigForm and applied without a remount.
  for (const field of [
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
    'titlePrefix',
    'maxBodyChars',
    'includePreview',
    'autoContinue.enabled',
    'autoContinue.message',
    'autoContinue.maxAttempts',
    'autoContinue.cooldownMs',
    'autoContinue.requireRetryExhausted',
    'autoContinue.respectProviderRetryAfter',
    'autoContinue.retryableCodes',
  ]) {
    assert.equal(volatile.has(field), true, `${field} must stay volatile`)
  }
  // Consumed when the plugin mounts: a profile-patch option that remounts.
  for (const field of ['channel', 'windowsAppId', 'windowsAppName', 'logFile']) {
    assert.equal(volatile.has(field), false, `${field} is a mount-time option, not a form field`)
  }
})


test('vendored schema/runtime libraries stay aligned with the verified DSH host', () => {
  const schemastery = JSON.parse(fs.readFileSync(new URL('../vendor/schemastery/package.json', import.meta.url), 'utf8'))
  const cosmokit = JSON.parse(fs.readFileSync(new URL('../vendor/cosmokit/package.json', import.meta.url), 'utf8'))
  assert.equal(schemastery.version, '3.20.1')
  assert.equal(schemastery.dependencies['@deepseek-ai/cosmokit'], '~1.10.1')
  assert.equal(cosmokit.version, '1.10.1')
})

test('config schema rejects out-of-range values before apply', () => {
  assert.throws(() => Config({ reminderMax: 99 }))
  assert.throws(() => Config({ maxBodyChars: 10 }))
  assert.throws(() => Config({ channel: 'carrier-pigeon' }))
  assert.throws(() => Config({ autoContinue: { maxAttempts: 0 } }))
  assert.throws(() => Config({ titlePrefix: 'x'.repeat(61) }))
})

test('normalizing a plain config keeps the runtime defaults', () => {
  const { config, warnings } = normalizeConfig({ logFile: undefined }, '/opt/task-notifier')
  assert.deepEqual(warnings, [])
  assert.equal(config.logFile, '/opt/task-notifier/task-notifier.log')
  assert.equal(config.reminderMs, 60_000)
  assert.equal(config.actionSound, true)
  assert.ok(Object.isFrozen(config))
})

test('normalization unwraps schemastery volatile references', () => {
  const ref = (value) => ({ get: () => value })
  const { config, warnings } = normalizeConfig(
    {
      notifyOnStart: ref(true),
      reminderMs: ref(120_000),
      locale: ref('en'),
      clickUrl: ref(false),
      autoContinue: { enabled: ref(false), message: ref('go'), retryableCodes: ref(['TRANSPORT']) },
    },
    '/opt/task-notifier',
  )
  assert.deepEqual(warnings, [])
  assert.equal(config.notifyOnStart, true)
  assert.equal(config.reminderMs, 120_000)
  assert.equal(config.locale, 'en')
  assert.equal(config.clickUrl, '', 'false disables the click action internally')
  assert.equal(config.autoContinue.enabled, false)
  assert.equal(config.autoContinue.message, 'go')
  assert.deepEqual(config.autoContinue.retryableCodes, ['TRANSPORT'])
  assert.equal(unwrapVolatile(ref('x')), 'x')
  assert.equal(unwrapVolatile('x'), 'x')
})

test('cloneConfig produces the mutable runtime snapshot used for volatile updates', () => {
  const { config } = normalizeConfig({}, '/opt/task-notifier')
  const mutable = cloneConfig(config)
  assert.notEqual(mutable, config)
  assert.notEqual(mutable.autoContinue, config.autoContinue)
  assert.equal(Object.isFrozen(mutable), false)
  mutable.reminderMs = 120_000
  mutable.autoContinue.message = 'go'
  assert.equal(config.reminderMs, 60_000)
  assert.equal(config.autoContinue.message, '继续')
  assert.equal(mutable.reminderMs, 120_000)
})
