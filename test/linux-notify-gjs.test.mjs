import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const HELPER = fileURLToPath(new URL('../lib/linux-notify-gjs.js', import.meta.url))
const source = readFileSync(HELPER, 'utf8')

class ExitSignal extends Error {
  constructor(code) {
    super(`exit ${code}`)
    this.code = code
  }
}

class FakeVariant {
  constructor(signature, value) {
    this.signature = signature
    this.value = value
  }
  deepUnpack() {
    return this.value
  }
}

class FakeVariantType {
  constructor(signature) {
    this.signature = signature
  }
}

function runHelper({ env = {}, emit = 'action', callError = null } = {}) {
  const state = {
    output: [],
    errors: [],
    exitCode: null,
    subscriptions: new Map(),
    calls: [],
    loop: null,
    nextId: 1,
  }
  const emitSignal = (member, values) => {
    for (const [, subscription] of state.subscriptions) {
      if (subscription.member !== member) continue
      subscription.callback(
        null,
        ':1.1',
        '/org/freedesktop/Notifications',
        'org.freedesktop.Notifications',
        member,
        new FakeVariant('(us)', values),
      )
    }
  }
  const connection = {
    signal_subscribe(sender, iface, member, path, arg0, flags, callback) {
      const id = state.nextId++
      state.subscriptions.set(id, { sender, iface, member, path, arg0, flags, callback })
      return id
    },
    signal_unsubscribe(id) {
      state.subscriptions.delete(id)
    },
    call_sync(...args) {
      state.calls.push(args)
      if (callError) throw callError
      state.loop.runHook = () => {
        if (emit === 'action') {
          emitSignal('ActionInvoked', [77, 'default'])
        } else if (emit === 'wrong-id-first') {
          emitSignal('ActionInvoked', [999, 'default'])
          emitSignal('ActionInvoked', [77, 'default'])
        } else if (emit === 'closed') {
          emitSignal('NotificationClosed', [77, 2])
        }
      }
      return new FakeVariant('(u)', [77])
    },
  }
  class MainLoop {
    constructor() {
      this.quitCalled = false
      this.runHook = null
      state.loop = this
    }
    quit() {
      this.quitCalled = true
    }
    run() {
      if (this.runHook) this.runHook()
    }
  }
  const imports = {
    gi: {
      Gio: {
        BusType: { SESSION: 1 },
        DBusCallFlags: { NONE: 0 },
        DBusSignalFlags: { NONE: 0 },
        bus_get_sync: () => connection,
      },
      GLib: {
        getenv: (name) => env[name] ?? null,
        Variant: FakeVariant,
        VariantType: FakeVariantType,
        MainLoop,
      },
    },
    system: {
      exit: (code) => {
        state.exitCode = code
        throw new ExitSignal(code)
      },
    },
  }
  let error = null
  try {
    new vm.Script(source, { filename: HELPER }).runInNewContext(
      {
        imports,
        print: (value) => state.output.push(String(value)),
        printerr: (value) => state.errors.push(String(value)),
      },
      { timeout: 2000 },
    )
  } catch (caught) {
    error = caught
  }
  return { state, error }
}

test('gjs helper sends Notify, subscribes first, and prints default on action', () => {
  const { state, error } = runHelper({
    env: {
      DSH_NOTIFY_APP_NAME: 'DSH',
      DSH_NOTIFY_ICON: '/tmp/icon.png',
      DSH_NOTIFY_TITLE: 'Title',
      DSH_NOTIFY_BODY: 'Body',
      DSH_NOTIFY_ACTION: 'Open DSH',
      DSH_NOTIFY_URGENCY: 'critical',
    },
    emit: 'action',
  })
  assert.equal(error, null)
  assert.deepEqual(state.output, ['default'])
  assert.deepEqual(state.errors, [])
  assert.equal(state.exitCode, null)
  assert.equal(state.subscriptions.size, 0, 'both subscriptions are removed on finish')
  assert.equal(state.loop.quitCalled, true)
  assert.equal(state.calls.length, 1)
  const call = state.calls[0]
  assert.equal(call[3], 'Notify')
  const request = call[4]
  assert.equal(request.signature, '(susssasa{sv}i)')
  assert.deepEqual(JSON.parse(JSON.stringify(request.value.slice(0, 6))), ['DSH', 0, '/tmp/icon.png', 'Title', 'Body', ['default', 'Open DSH']])
  assert.equal(request.value[6].urgency.value, 2)
  assert.equal(request.value[7], -1)
  assert.equal(call[7], 5000)
})

test('gjs helper ignores ActionInvoked for another notification id', () => {
  const { state, error } = runHelper({ emit: 'wrong-id-first', env: { DSH_NOTIFY_ACTION: 'Open DSH' } })
  assert.equal(error, null)
  assert.deepEqual(state.output, ['default'])
})

test('gjs helper exits quietly when NotificationClosed arrives', () => {
  const { state, error } = runHelper({ emit: 'closed', env: { DSH_NOTIFY_ACTION: 'Open DSH' } })
  assert.equal(error, null)
  assert.deepEqual(state.output, [])
  assert.equal(state.loop.quitCalled, true)
})

test('gjs helper reports a Notify failure through stderr and exit code 1', () => {
  const { state, error } = runHelper({ callError: new Error('no session bus'), env: { DSH_NOTIFY_ACTION: 'Open DSH' } })
  assert.ok(error instanceof ExitSignal)
  assert.equal(error.code, 1)
  assert.equal(state.exitCode, 1)
  assert.match(state.errors.join('\n'), /no session bus/)
})

