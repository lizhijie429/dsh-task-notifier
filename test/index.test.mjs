import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { apply } from '../index.mjs'

const MOUNT_KEY = Symbol.for('dsh-task-notifier.mount')
const MIGRATION_KEY = Symbol.for('dsh-task-notifier.migration')

// Mounting resolves the user-level state directory; point it at a throwaway home
// so the suite never reads or writes the developer's real `~/.dsh`.
process.env.DSH_HOME = fs.mkdtempSync(path.join(os.tmpdir(), 'task-notifier-index-'))

function makeCtx() {
  const cleanups = []
  const labels = []
  return {
    cleanups,
    labels,
    logger: () => ({ info() {}, warn() {}, error() {} }),
    effect(fn, label) {
      cleanups.push(fn())
      labels.push(label)
    },
    on() {
      return () => {}
    },
    get() {
      return undefined
    },
    agents: { get() {} },
  }
}

/** Dispose every registered effect, lifecycle first (reverse registration order). */
function disposeAll(ctx) {
  for (const cleanup of [...ctx.cleanups].reverse()) {
    if (typeof cleanup === 'function') cleanup()
  }
}

test('a duplicate mount is rejected until the first instance unloads', () => {
  delete globalThis[MOUNT_KEY]
  try {
    const first = makeCtx()
    apply(first, { channel: 'log', logFile: false })
    assert.equal(first.cleanups.length, 2, 'volatile-config and lifecycle effects')
    assert.ok(first.labels.includes('task-notifier.lifecycle()'))

    const second = makeCtx()
    apply(second, { channel: 'log', logFile: false })
    assert.equal(second.cleanups.length, 0, 'the duplicate registers nothing')

    disposeAll(first)
    assert.equal(globalThis[MOUNT_KEY], undefined, 'unload releases the latch')

    const third = makeCtx()
    apply(third, { channel: 'log', logFile: false })
    assert.equal(third.cleanups.length, 2, 'a fresh mount is admitted after unload')
    disposeAll(third)
  } finally {
    delete globalThis[MOUNT_KEY]
  }
})

test('a failed lifecycle registration releases the mount latch', () => {
  delete globalThis[MOUNT_KEY]
  try {
    const broken = makeCtx()
    broken.effect = () => {
      throw new Error('registration failed')
    }
    assert.throws(() => apply(broken, { channel: 'log', logFile: false }), /registration failed/)
    assert.equal(globalThis[MOUNT_KEY], undefined, 'the latch must not survive a failed mount')

    const retry = makeCtx()
    apply(retry, { channel: 'log', logFile: false })
    assert.equal(retry.cleanups.length, 2, 'a later mount is admitted')
    assert.ok(retry.labels.includes('task-notifier.lifecycle()'))
    disposeAll(retry)
  } finally {
    delete globalThis[MOUNT_KEY]
  }
})

test('a legacy settings sidecar is migrated into the profile config on mount', async () => {
  delete globalThis[MOUNT_KEY]
  const stateDir = path.join(process.env.DSH_HOME, 'task-notifier')
  fs.mkdirSync(stateDir, { recursive: true })
  const sidecar = path.join(stateDir, 'user-settings.json')
  fs.writeFileSync(sidecar, JSON.stringify({ reminderMs: 120000 }), 'utf8')
  const edits = []
  try {
    const ctx = makeCtx()
    ctx.fiber = { entry: { options: { id: 'task-notifier' } } }
    const configEditor = {
      async edit(entry, change) {
        edits.push({ entry, next: change({ titlePrefix: 'DSH' }) })
      },
    }
    ctx.get = (name) => (name === 'configEditor' ? configEditor : undefined)
    apply(ctx, { channel: 'log', logFile: false })
    // The migration is deferred one macrotask so the plugin fiber is ACTIVE.
    for (let attempt = 0; attempt < 50 && !fs.existsSync(`${sidecar}.migrated`); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    assert.equal(edits.length, 1)
    assert.deepEqual(edits[0].next, { titlePrefix: 'DSH', reminderMs: 120000 })
    assert.equal(fs.existsSync(sidecar), false)
    assert.equal(fs.existsSync(`${sidecar}.migrated`), true)
    disposeAll(ctx)
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true })
    delete globalThis[MIGRATION_KEY]
    delete globalThis[MOUNT_KEY]
  }
})

test('a sidecar that cannot be migrated never overrides the runtime config', async () => {
  delete globalThis[MOUNT_KEY]
  const stateDir = path.join(process.env.DSH_HOME, 'task-notifier')
  fs.mkdirSync(stateDir, { recursive: true })
  const sidecar = path.join(stateDir, 'user-settings.json')
  fs.writeFileSync(sidecar, JSON.stringify({ notifyOnStart: true, notifyOnComplete: false }), 'utf8')
  try {
    const ctx = makeCtx()
    // No configEditor / fiber: the migration is skipped and the file is kept.
    apply(ctx, { channel: 'log' })
    for (let attempt = 0; attempt < 50 && !fs.existsSync(path.join(stateDir, 'task-notifier.log')); attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
    await new Promise((resolve) => setTimeout(resolve, 20))
    disposeAll(ctx)
    assert.equal(fs.existsSync(sidecar), true, 'a skipped migration keeps the user data')
    const lines = fs
      .readFileSync(path.join(stateDir, 'task-notifier.log'), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    const mounted = lines.find((entry) => entry.event === 'plugin.mounted')
    assert.ok(mounted, 'the mount was logged')
    assert.equal(mounted.data.config.notifyOnStart, false, 'the profile config wins over the sidecar')
    assert.equal(mounted.data.config.notifyOnComplete, true)
    assert.ok(lines.some((entry) => entry.event === 'settings.migration.skipped'))
  } finally {
    fs.rmSync(stateDir, { recursive: true, force: true })
    delete globalThis[MIGRATION_KEY]
    delete globalThis[MOUNT_KEY]
  }
})
