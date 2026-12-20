import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  hasUserSettings,
  markUserSettingsMigrated,
  migrateUserSettings,
  migratedSettingsPath,
  readUserSettings,
  userSettingsPath,
} from '../lib/settings-migration.mjs'

function tempStateDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'task-notifier-migration-'))
}

function writeSidecar(dir, value) {
  fs.writeFileSync(userSettingsPath(dir), `${JSON.stringify(value, null, 2)}\n`, 'utf8')
}

/** Fake `configEditor` recording the change function and the merged result. */
function makeEditor({ fail = false } = {}) {
  const edits = []
  return {
    edits,
    async edit(entry, change) {
      if (fail) throw new Error('profile is read-only')
      edits.push({ entry, next: change({ titlePrefix: 'DSH', reminderMs: 60000 }) })
    },
  }
}

test('a legacy sidecar is copied into the profile config once and renamed', async () => {
  const dir = tempStateDir()
  const events = []
  const logs = []
  try {
    writeSidecar(dir, { reminderMs: 120000, autoContinue: { enabled: false } })
    const editor = makeEditor()
    const entry = { options: { id: 'task-notifier' } }
    const result = await migrateUserSettings({
      stateDir: dir,
      editor,
      entry,
      log: (message) => logs.push(message),
      fileLog: (event, data) => events.push({ event, data }),
    })
    assert.equal(result, 'migrated')
    assert.equal(editor.edits.length, 1)
    assert.equal(editor.edits[0].entry, entry)
    assert.deepEqual(editor.edits[0].next, {
      titlePrefix: 'DSH',
      reminderMs: 120000,
      autoContinue: { enabled: false },
    })
    assert.equal(hasUserSettings(dir), false)
    assert.equal(fs.existsSync(migratedSettingsPath(dir)), true)
    assert.equal(fs.existsSync(userSettingsPath(dir)), false)
    assert.equal(readUserSettings(dir), undefined, 'the renamed file is no longer read as a sidecar')
    assert.ok(logs.some((message) => message.includes('migrated 2 saved setting(s)')))
    assert.equal(events.at(-1).event, 'settings.migrated')
    assert.deepEqual(events.at(-1).data.keys, ['reminderMs', 'autoContinue'])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('no sidecar means nothing to migrate', async () => {
  const dir = tempStateDir()
  try {
    const events = []
    const result = await migrateUserSettings({
      stateDir: dir,
      editor: makeEditor(),
      entry: {},
      fileLog: (event) => events.push(event),
    })
    assert.equal(result, 'none')
    assert.deepEqual(events, [])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('without a config editor the sidecar is kept and never applied', async () => {
  const dir = tempStateDir()
  const warnings = []
  const events = []
  try {
    writeSidecar(dir, { reminderMs: 120000 })
    const result = await migrateUserSettings({
      stateDir: dir,
      editor: undefined,
      entry: { id: 'task-notifier' },
      warn: (message) => warnings.push(message),
      fileLog: (event, data) => events.push({ event, data }),
    })
    assert.equal(result, 'skipped')
    assert.equal(hasUserSettings(dir), true, 'a failed migration never loses the user data')
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /profile config is authoritative/)
    assert.deepEqual(events, [{ event: 'settings.migration.skipped', data: { path: userSettingsPath(dir), reason: 'no-editor', keys: ['reminderMs'] } }])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('without a loader entry the sidecar is kept', async () => {
  const dir = tempStateDir()
  try {
    writeSidecar(dir, { reminderMs: 120000 })
    const editor = makeEditor()
    const result = await migrateUserSettings({ stateDir: dir, editor, entry: undefined })
    assert.equal(result, 'skipped')
    assert.equal(editor.edits.length, 0)
    assert.equal(hasUserSettings(dir), true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a failing profile write keeps the sidecar and logs the failure', async () => {
  const dir = tempStateDir()
  const warnings = []
  const events = []
  try {
    writeSidecar(dir, { reminderMs: 120000 })
    const result = await migrateUserSettings({
      stateDir: dir,
      editor: makeEditor({ fail: true }),
      entry: { id: 'task-notifier' },
      warn: (message) => warnings.push(message),
      fileLog: (event, data) => events.push({ event, data }),
    })
    assert.equal(result, 'failed')
    assert.equal(hasUserSettings(dir), true)
    assert.match(warnings[0], /could not migrate legacy user settings/)
    assert.equal(events[0].event, 'settings.migration.failed')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a malformed sidecar is reported and left in place', async () => {
  const dir = tempStateDir()
  const warnings = []
  try {
    fs.writeFileSync(userSettingsPath(dir), '{ not json', 'utf8')
    const result = await migrateUserSettings({ stateDir: dir, editor: makeEditor(), entry: {}, warn: (m) => warnings.push(m) })
    assert.equal(result, 'skipped')
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /not valid JSON/)
    assert.equal(hasUserSettings(dir), true)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('marking a sidecar migrated overwrites a stale backup', () => {
  const dir = tempStateDir()
  try {
    writeSidecar(dir, { reminderMs: 1 })
    fs.writeFileSync(migratedSettingsPath(dir), 'older', 'utf8')
    const renamed = markUserSettingsMigrated(dir)
    assert.equal(renamed, migratedSettingsPath(dir))
    assert.equal(fs.readFileSync(renamed, 'utf8').includes('reminderMs'), true)
    assert.equal(hasUserSettings(dir), false)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
