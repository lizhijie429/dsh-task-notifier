import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  buildAppleScript,
  createNotifier,
  escapeAppleScript,
  findExecutableOnPath,
  resolveChannel,
  resolveEffectiveChannel,
  resolveWindowsPowerShell,
  runCommand,
} from '../lib/notify.mjs'

test('resolveChannel maps automatic mode per platform', () => {
  assert.equal(resolveChannel('auto', 'win32'), 'windows')
  assert.equal(resolveChannel('auto', 'darwin'), 'macos')
  assert.equal(resolveChannel('auto', 'linux'), 'linux')
  assert.equal(resolveChannel('auto', 'freebsd'), 'log')
  assert.equal(resolveChannel('windows', 'darwin'), 'windows', 'explicit channel wins')
  assert.equal(resolveChannel('log', 'win32'), 'log')
  assert.equal(resolveChannel('none', 'win32'), 'none')
})

test('channel probing degrades to log when the OS helper is missing', () => {
  const missing = { existsSync: () => false }
  assert.equal(resolveEffectiveChannel('log'), 'log')
  assert.equal(resolveEffectiveChannel('none'), 'none')
  assert.equal(resolveEffectiveChannel('windows', 'win32', { PATH: '' }, missing), 'log')
  assert.equal(resolveEffectiveChannel('linux', 'linux', { PATH: '' }, missing), 'log')
  assert.equal(resolveEffectiveChannel('macos', 'darwin', { PATH: '' }, missing), 'log')
  assert.equal(findExecutableOnPath('definitely-not-a-real-helper-xyz', { PATH: '' }), undefined)
  assert.ok(findExecutableOnPath('node', process.env, process.platform))
})

test('channel probing finds platform helpers in known OS directories without PATH', () => {
  const matches = (expected) => (candidate) => candidate.replace(/\\/g, '/') === expected
  assert.equal(
    resolveEffectiveChannel('linux', 'linux', { PATH: '' }, { existsSync: matches('/usr/bin/notify-send') }),
    'linux',
  )
  assert.equal(
    resolveEffectiveChannel('macos', 'darwin', { PATH: '' }, { existsSync: matches('/usr/bin/osascript') }),
    'macos',
  )
  assert.equal(
    resolveEffectiveChannel('linux', 'linux', { PATH: '' }, { existsSync: matches('/snap/bin/notify-send') }),
    'linux',
  )
})

test('AppleScript escaping quotes, backslashes and newlines', () => {
  assert.equal(escapeAppleScript('say "hi"\\now'), 'say \\"hi\\"\\\\now')
  assert.equal(escapeAppleScript('line1\nline2'), 'line1 line2')
  assert.equal(escapeAppleScript('bell\u0007esc\u001bdel\u007f'), 'bell esc del ')
  assert.equal(
    buildAppleScript('DSH · 任务完成', '会话：demo'),
    'display notification "会话：demo" with title "DSH · 任务完成"',
  )
  assert.equal(
    buildAppleScript('DSH · 需要授权', '会话：demo', true),
    'display notification "会话：demo" with title "DSH · 需要授权" sound name "Glass"',
  )
})

test('action alerts request sound on Windows and critical urgency on Linux', async () => {
  const windowsRuns = []
  const windows = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    run: async (command, args, options) => {
      windowsRuns.push(options.env)
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  await windows.dispatch({ title: 'approval', body: 'b' }, { phase: 'approval' })
  await windows.dispatch({ title: 'complete', body: 'b' }, { phase: 'complete' })
  assert.equal(windowsRuns[0].DSH_NOTIFY_SOUND, '1')
  assert.equal(windowsRuns[1].DSH_NOTIFY_SOUND, '0')

  const linuxRuns = []
  const linux = createNotifier({
    config: { channel: 'linux' },
    platform: 'linux',
    linuxIconPath: '',
    run: async (command, args) => {
      linuxRuns.push({ command, args })
      return { code: 0, stdout: '', stderr: '' }
    },
  })
  await linux.dispatch({ title: 'question', body: 'b' }, { phase: 'question' })
  await linux.dispatch({ title: 'complete', body: 'b' }, { phase: 'complete' })
  assert.deepEqual(linuxRuns[0].args.slice(0, 4), ['-a', 'DSH', '-u', 'critical'])
  assert.equal(linuxRuns[1].args.includes('-u'), false)
})

test('the master switch suppresses dispatch entirely', async () => {
  const runs = []
  const events = []
  const notifier = createNotifier({
    config: { channel: 'log', enabled: false },
    platform: 'linux',
    run: async () => {
      runs.push(1)
      return { code: 0, stdout: '', stderr: '' }
    },
    fileLog: (event, data) => events.push({ event, data }),
  })
  const result = await notifier.dispatch({ title: 't', body: 'b' }, { phase: 'complete' })
  assert.equal(result.ok, true)
  assert.equal(result.detail, 'disabled')
  assert.equal(runs.length, 0, 'no OS helper is spawned')
  assert.equal(events.at(-1).event, 'notification.suppressed')
  assert.equal(events.at(-1).data.reason, 'disabled')
})

test('runCommand captures stdout and exit codes', async () => {
  const result = await runCommand(process.execPath, ['-e', "process.stdout.write('hello')"])
  assert.equal(result.code, 0)
  assert.equal(result.stdout, 'hello')
  assert.equal(result.timedOut, false)
})

test('runCommand reports spawn failures without throwing', async () => {
  const result = await runCommand(process.execPath, ['-e', "process.stderr.write('boom'); process.exit(3)"])
  assert.equal(result.code, 3)
  assert.match(result.stderr, /boom/)
})

test('runCommand timeout terminates the helper and reports timedOut', async () => {
  const started = Date.now()
  const result = await runCommand(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { timeoutMs: 300 })
  assert.equal(result.timedOut, true)
  assert.equal(result.code, null)
  // The helper would run 30 s, so finishing under 20 s proves the kill did not
  // wait for it; the bound is loose enough for a loaded machine to schedule the
  // kill and the spawn of node.exe without turning this into a timing test.
  assert.ok(Date.now() - started < 20_000, 'the timeout must not wait for the helper')
})

test('linux channel passes the configured application name', async () => {
  const invocations = []
  const notifier = createNotifier({
    config: { channel: 'linux', titlePrefix: 'MyPrefix' },
    platform: 'linux',
    run: async (command, args) => {
      invocations.push({ command, args })
      return { code: 0, stdout: '', stderr: '' }
    },
  })
  await notifier.dispatch({ title: 't', body: 'b' })
  assert.ok(invocations[0].command.endsWith('notify-send'))
  assert.deepEqual(invocations[0].args.slice(0, 2), ['-a', 'MyPrefix'])

  const fallback = []
  const defaultNotifier = createNotifier({
    config: { channel: 'linux' },
    platform: 'linux',
    run: async (command, args) => {
      fallback.push({ command, args })
      return { code: 0, stdout: '', stderr: '' }
    },
  })
  await defaultNotifier.dispatch({ title: 't', body: 'b' })
  assert.deepEqual(fallback[0].args.slice(0, 2), ['-a', 'DSH'])
})

test('linux channel separates options from the summary and can use an icon', async () => {
  const invocations = []
  const notifier = createNotifier({
    config: { channel: 'linux' },
    platform: 'linux',
    linuxIconPath: '/tmp/icon.png',
    run: async (command, args) => {
      invocations.push({ command, args })
      return { code: 0, stdout: '', stderr: '' }
    },
  })
  await notifier.dispatch({ title: '-starts-with-dash', body: 'body' })
  const args = invocations[0].args
  assert.deepEqual(args.slice(0, 2), ['-a', 'DSH'])
  assert.deepEqual(args.slice(2, 4), ['-i', '/tmp/icon.png'])
  assert.equal(args[4], '--', 'a summary starting with a dash must not be parsed as an option')
  assert.deepEqual(args.slice(5), ['-starts-with-dash', 'body'])

  const noIcon = createNotifier({
    config: { channel: 'linux' },
    platform: 'linux',
    linuxIconPath: '',
    run: async (command, args) => {
      invocations.push({ command, args })
      return { code: 0, stdout: '', stderr: '' }
    },
  })
  await noIcon.dispatch({ title: 't', body: 'b' })
  assert.equal(invocations[1].args[2], '--')
})

test('an explicit channel override wins over the configured channel', async () => {
  const invoked = []
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    channelOverride: 'log',
    log: () => {},
    fileLog: () => {},
    run: async () => {
      invoked.push('spawn')
      return { code: 0, stdout: '', stderr: '' }
    },
  })
  assert.equal(notifier.channel, 'log')
  const result = await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(result.ok, true)
  assert.equal(invoked.length, 0)
})

test('log channel never shells out and reports success', async () => {
  const lines = []
  const notifier = createNotifier({
    config: { channel: 'log' },
    platform: 'linux',
    log: (level, message) => lines.push(`${level}:${message}`),
    fileLog: () => {},
  })
  assert.equal(notifier.channel, 'log')
  const result = await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(result.ok, true)
  assert.match(lines[0], /notify\/log/)
})

test('none channel suppresses every sink', async () => {
  const calls = []
  const notifier = createNotifier({
    config: { channel: 'none' },
    platform: 'win32',
    log: () => calls.push('log'),
    fileLog: () => calls.push('file'),
  })
  const result = await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(result.ok, true)
  assert.deepEqual(calls, ['file'])
})

test('windows channel passes text through environment, not argv', async () => {
  const invocations = []
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    windowsAppId: 'DSH.TaskNotifier',
    windowsIconPath: 'C:\\plugins\\assets\\tray.ico',
    run: async (command, args, options) => {
      invocations.push({ command, args, env: options.env })
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  const result = await notifier.dispatch({ title: 'a "quoted" title', body: 'line1\nline2' })
  assert.equal(result.ok, true)
  assert.equal(invocations.length, 1)
  assert.equal(invocations[0].args.at(-2), '-File')
  assert.ok(invocations[0].args.at(-1).endsWith('win-toast.ps1'))
  assert.equal(invocations[0].env.DSH_NOTIFY_TITLE, 'a "quoted" title')
  assert.equal(invocations[0].env.DSH_NOTIFY_BODY, 'line1\nline2')
  assert.equal(invocations[0].env.DSH_NOTIFY_AUMID, 'DSH.TaskNotifier')
  assert.equal(invocations[0].env.DSH_NOTIFY_ICON, 'C:\\plugins\\assets\\tray.ico')
})

test('windows channel keeps the PowerShell identity when no AUMID is supplied', async () => {
  const invocations = []
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    env: { PATH: '' },
    run: async (command, args, options) => {
      invocations.push({ command, args, env: options.env })
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(invocations[0].command, 'powershell.exe')
  assert.equal(invocations[0].env.DSH_NOTIFY_AUMID, undefined)
  assert.equal(invocations[0].env.DSH_NOTIFY_ICON, undefined)
})

test('windows toast exposes the localized open action when clickUrl is set', async () => {
  const invocations = []
  const notifier = createNotifier({
    config: { channel: 'windows', clickUrl: 'dsh://open', locale: 'en' },
    platform: 'win32',
    run: async (command, args, options) => {
      invocations.push({ command, args, env: options.env })
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(invocations[0].env.DSH_NOTIFY_LAUNCH, 'dsh://open')
  assert.equal(invocations[0].env.DSH_NOTIFY_ACTION, 'Open DSH')

  const disabled = createNotifier({
    config: { channel: 'windows', clickUrl: '' },
    platform: 'win32',
    run: async (command, args, options) => {
      invocations.push({ command, args, env: options.env })
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  await disabled.dispatch({ title: 't', body: 'b' })
  assert.equal(invocations[1].env.DSH_NOTIFY_LAUNCH, undefined)
  assert.equal(invocations[1].env.DSH_NOTIFY_ACTION, undefined)
})

test('failed dispatch is reported, never thrown', async () => {
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    run: async () => ({ code: 1, stdout: '', stderr: 'toast denied', timedOut: false }),
  })
  const result = await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(result.ok, false)
  assert.equal(result.detail, 'toast denied')
})

test('windows dispatch reports the toast mode and degrades visibly', async () => {
  const events = []
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    run: async () => ({ code: 0, stdout: 'BALLOON_OK\n', stderr: '', timedOut: false }),
    fileLog: (event, data) => events.push({ event, data }),
  })
  const result = await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(result.mode, 'BALLOON_OK')
  const sent = events.find((entry) => entry.event === 'notification.sent')
  assert.equal(sent.data.mode, 'BALLOON_OK')
  assert.equal(sent.data.degraded, true)
})

test('windowsImagePath wins over windowsIconPath for the banner image', async () => {
  const invocations = []
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    windowsIconPath: 'C:\\plugins\\assets\\tray.ico',
    windowsImagePath: 'C:\\plugins\\assets\\icon.png',
    run: async (command, args, options) => {
      invocations.push({ env: options.env })
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(invocations[0].env.DSH_NOTIFY_ICON, 'C:\\plugins\\assets\\icon.png')
})

test('dispatches are serialized', async () => {
  const order = []
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    run: async () => {
      order.push('start')
      await gate
      order.push('end')
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  const first = notifier.dispatch({ title: '1', body: 'b' })
  const second = notifier.dispatch({ title: '2', body: 'b' })
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(order, ['start'], 'the second dispatch waits for the first')
  release()
  await Promise.all([first, second])
  assert.deepEqual(order, ['start', 'end', 'start', 'end'])
})

test('a burst beyond the queue cap drops progress but keeps terminal notifications', async () => {
  const runs = []
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    maxQueued: 2,
    run: async () => {
      runs.push('run')
      await gate
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  const first = notifier.dispatch({ title: 's1', body: 'b' }, { phase: 'step' })
  const second = notifier.dispatch({ title: 's2', body: 'b' }, { phase: 'step' })
  const third = notifier.dispatch({ title: 's3', body: 'b' }, { phase: 'step' })
  const terminal = notifier.dispatch({ title: 'failed', body: 'b' }, { phase: 'error' })
  release()
  const results = await Promise.all([first, second, third, terminal])
  // s1 is in flight; the queue holds s2/s3; the terminal one pushes s2 out.
  assert.equal(runs.length, 3)
  assert.equal(results[1].ok, false)
  assert.match(results[1].detail, /dropped/)
  assert.equal(results[3].ok, true)
})

test('a full queue keeps an approval alert and drops a completion first', async () => {
  const titles = []
  let release
  const gate = new Promise((resolve) => {
    release = resolve
  })
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    maxQueued: 2,
    run: async (command, args, options) => {
      titles.push(options.env.DSH_NOTIFY_TITLE)
      await gate
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  const first = notifier.dispatch({ title: 'first', body: 'b' }, { phase: 'complete' })
  const second = notifier.dispatch({ title: 'second', body: 'b' }, { phase: 'complete' })
  const third = notifier.dispatch({ title: 'third', body: 'b' }, { phase: 'complete' })
  const approval = notifier.dispatch({ title: 'approval', body: 'b' }, { phase: 'approval' })
  release()
  const results = await Promise.all([first, second, third, approval])
  assert.equal(results[1].ok, false, 'the oldest completion is dropped')
  assert.equal(results[3].ok, true, 'the approval alert is kept')
  assert.ok(titles.includes('approval'))
  assert.ok(!titles.includes('second'))
})

// Built dynamically so this test does not commit a literal credential-like
// assignment (the push privacy guard scans committed content).
const credentialVariable = ['PROVIDER', 'API_KEY'].join('_')

test('notification helpers do not inherit Host secrets', async () => {
  const previous = process.env[credentialVariable]
  process.env[credentialVariable] = 'placeholder-credential-value'
  try {
    const invocations = []
    const notifier = createNotifier({
      config: { channel: 'windows' },
      platform: 'win32',
      run: async (command, args, options) => {
        invocations.push({ command, args, options })
        return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
      },
    })
    await notifier.dispatch({ title: 't', body: 'b' })
    assert.equal(invocations[0].options.env[credentialVariable], undefined)
    assert.equal(invocations[0].options.env.DSH_NOTIFY_TITLE, 't')
    assert.equal(invocations[0].options.replaceEnv, true)
    assert.ok(invocations[0].options.env.PATH, 'the OS helper still needs PATH')
  } finally {
    if (previous === undefined) delete process.env[credentialVariable]
    else process.env[credentialVariable] = previous
  }
})

test('debug logs keep the full copy while the toast may be redacted', async () => {
  const logs = []
  const notifier = createNotifier({
    config: { channel: 'log' },
    platform: 'linux',
    log: () => {},
    fileLog: (event, data) => logs.push({ event, data }),
  })
  await notifier.dispatch(
    { title: 't', body: 'redacted' },
    { phase: 'approval', logNotification: { title: 't', body: 'full details' } },
  )
  const log = logs.find((entry) => entry.event === 'notification.log')
  assert.equal(log.data.body, 'full details')
})

function fakeChild() {
  const child = new EventEmitter()
  child.stdout = new EventEmitter()
  child.stderr = new EventEmitter()
  child.kill = () => {
    child.killed = true
  }
  return child
}

const TOAST_SCRIPT_PATH = fileURLToPath(new URL('../lib/win-toast.ps1', import.meta.url))

test('windows click target and locale come from the live config, not mount-time state', async () => {
  const config = { channel: 'windows', clickUrl: 'dsh://open', locale: 'en' }
  const runs = []
  const notifier = createNotifier({
    config,
    platform: 'win32',
    run: async (command, args, options) => {
      runs.push(options.env)
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  await notifier.dispatch({ title: 't', body: 'b' })
  config.clickUrl = 'https://example.invalid/workspace'
  config.locale = 'zh'
  await notifier.dispatch({ title: 't', body: 'b' })
  config.clickUrl = ''
  await notifier.dispatch({ title: 't', body: 'b' })

  assert.equal(runs[0].DSH_NOTIFY_LAUNCH, 'dsh://open')
  assert.equal(runs[0].DSH_NOTIFY_ACTION, 'Open DSH')
  assert.equal(runs[1].DSH_NOTIFY_LAUNCH, 'https://example.invalid/workspace')
  assert.equal(runs[1].DSH_NOTIFY_ACTION, '打开 DSH')
  assert.equal(runs[2].DSH_NOTIFY_LAUNCH, undefined)
  assert.equal(runs[2].DSH_NOTIFY_ACTION, undefined)
})

test('macOS uses terminal-notifier -open for clickable notifications', async () => {
  const invocations = []
  const notifier = createNotifier({
    config: { channel: 'macos', clickUrl: 'dsh://open', locale: 'en', actionSound: true },
    platform: 'darwin',
    macHelper: { kind: 'terminal-notifier', command: '/opt/homebrew/bin/terminal-notifier' },
    run: async (command, args) => {
      invocations.push({ command, args })
      return { code: 0, stdout: '', stderr: '', timedOut: false }
    },
  })
  const result = await notifier.dispatch({ title: 'Approval', body: 'Check it' }, { phase: 'approval' })
  assert.equal(notifier.clickMode, 'terminal-notifier')
  assert.equal(notifier.clickable, true)
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'TERMINAL_NOTIFIER')
  assert.equal(result.clickable, true)
  assert.equal(invocations[0].command, '/opt/homebrew/bin/terminal-notifier')
  assert.deepEqual(invocations[0].args.slice(-4), ['-sound', 'Glass', '-open', 'dsh://open'])

  const disabled = []
  const noClick = createNotifier({
    config: { channel: 'macos', clickUrl: '', locale: 'en' },
    platform: 'darwin',
    macHelper: { kind: 'terminal-notifier', command: 'terminal-notifier' },
    run: async (command, args) => {
      disabled.push(args)
      return { code: 0, stdout: '', stderr: '', timedOut: false }
    },
  })
  await noClick.dispatch({ title: 't', body: 'b' })
  assert.equal(disabled[0].includes('-open'), false)
})

test('macOS falls back to osascript and reports the missing click capability', async () => {
  const invocations = []
  const events = []
  const notifier = createNotifier({
    config: { channel: 'macos', clickUrl: 'dsh://open', locale: 'en' },
    platform: 'darwin',
    macHelper: { kind: 'osascript', command: 'osascript' },
    run: async (command, args) => {
      invocations.push({ command, args })
      return { code: 0, stdout: '', stderr: '', timedOut: false }
    },
    fileLog: (event, data) => events.push({ event, data }),
  })
  const result = await notifier.dispatch({ title: 'T', body: 'B' })
  assert.equal(notifier.clickMode, 'osascript')
  assert.equal(notifier.clickable, false)
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'OSASCRIPT')
  assert.equal(result.clickable, false)
  assert.equal(result.degraded, true)
  assert.equal(invocations[0].command, 'osascript')
  assert.equal(invocations[0].args[0], '-e')
  const sent = events.find((entry) => entry.event === 'notification.sent')
  assert.equal(sent.data.clickable, false)
  assert.equal(sent.data.degraded, true)
})

test('linux notify-send -A opens clickUrl when the default action is invoked', async () => {
  const opened = []
  const events = []
  const children = []
  const notifier = createNotifier({
    config: { channel: 'linux', clickUrl: 'dsh://open', locale: 'en', titlePrefix: 'DSH' },
    platform: 'linux',
    linuxClickMode: 'notify-send',
    linuxNotifySend: 'notify-send',
    actionStartGraceMs: 1000,
    spawn: (command, args) => {
      const child = fakeChild()
      child.spawnArgs = args
      children.push(child)
      queueMicrotask(() => {
        child.stdout.emit('data', 'default\n')
        child.emit('close', 0)
      })
      return child
    },
    openUrl: async (url) => {
      opened.push(url)
    },
    run: async () => {
      throw new Error('plain notify-send should not be used in action mode')
    },
    fileLog: (event, data) => events.push({ event, data }),
  })
  const result = await notifier.dispatch({ title: 'Done', body: 'Session' }, { phase: 'complete' })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(notifier.clickMode, 'notify-send')
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'NOTIFY_SEND_ACTION')
  assert.deepEqual(opened, ['dsh://open'])
  const args = children[0].spawnArgs
  assert.ok(args.includes('-A'))
  assert.ok(args.includes('default=Open DSH'))
  assert.equal(args.includes('--'), true)
  assert.ok(events.some((entry) => entry.event === 'notification.action'))
  assert.ok(events.some((entry) => entry.event === 'notification.opened'))
})

test('a waiting linux action helper does not block the dispatch queue', async () => {
  const opened = []
  const children = []
  const notifier = createNotifier({
    config: { channel: 'linux', clickUrl: 'dsh://open', locale: 'en' },
    platform: 'linux',
    linuxClickMode: 'notify-send',
    linuxNotifySend: 'notify-send',
    actionStartGraceMs: 5,
    spawn: () => {
      const child = fakeChild()
      children.push(child)
      return child
    },
    openUrl: async (url) => {
      opened.push(url)
    },
  })
  const result = await notifier.dispatch({ title: 'T', body: 'B' }, { phase: 'complete' })
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'NOTIFY_SEND_ACTION')
  assert.equal(result.detail, 'waiting for action')

  children[0].stdout.emit('data', 'default\n')
  children[0].emit('close', 0)
  await new Promise((resolve) => setImmediate(resolve))
  assert.deepEqual(opened, ['dsh://open'])
})

test('legacy libnotify falls back to the gjs helper and opens on the default action', async () => {
  const opened = []
  const invocations = []
  const children = []
  const notifier = createNotifier({
    config: { channel: 'linux', clickUrl: 'dsh://open', locale: 'en', titlePrefix: 'DSH' },
    platform: 'linux',
    linuxClickMode: 'gjs',
    linuxGjs: 'gjs',
    linuxNotifySend: 'notify-send',
    actionStartGraceMs: 1000,
    spawn: (command, args, options) => {
      const child = fakeChild()
      invocations.push({ command, args, env: options.env })
      children.push(child)
      queueMicrotask(() => {
        child.stdout.emit('data', 'default\n')
        child.emit('close', 0)
      })
      return child
    },
    openUrl: async (url) => {
      opened.push(url)
    },
    run: async () => {
      throw new Error('plain notify-send should not be used in gjs action mode')
    },
  })
  const result = await notifier.dispatch({ title: 'T', body: 'B' }, { phase: 'complete' })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(notifier.clickMode, 'gjs')
  assert.equal(notifier.clickable, true)
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'GJS_ACTION')
  assert.deepEqual(opened, ['dsh://open'])
  assert.equal(invocations[0].command, 'gjs')
  assert.ok(invocations[0].args[0].endsWith('linux-notify-gjs.js'))
  assert.equal(invocations[0].env.DSH_NOTIFY_APP_NAME, 'DSH')
  assert.equal(invocations[0].env.DSH_NOTIFY_TITLE, 'T')
  assert.equal(invocations[0].env.DSH_NOTIFY_BODY, 'B')
  assert.equal(invocations[0].env.DSH_NOTIFY_ACTION, 'Open DSH')
  assert.equal(invocations[0].env.DSH_NOTIFY_URGENCY, 'normal')
})

test('a gjs helper failure is reported without throwing or sending a duplicate', async () => {
  const runs = []
  const notifier = createNotifier({
    config: { channel: 'linux', clickUrl: 'dsh://open', locale: 'en' },
    platform: 'linux',
    linuxClickMode: 'gjs',
    linuxGjs: 'gjs',
    linuxNotifySend: 'notify-send',
    spawn: () => {
      const child = fakeChild()
      queueMicrotask(() => {
        child.stderr.emit('data', 'no session bus\n')
        child.emit('close', 1)
      })
      return child
    },
    run: async (command, args) => {
      runs.push({ command, args })
      return { code: 0, stdout: '', stderr: '', timedOut: false }
    },
  })
  const result = await notifier.dispatch({ title: 'T', body: 'B' }, { phase: 'complete' })
  assert.equal(result.ok, false)
  assert.equal(result.mode, 'GJS_ACTION')
  assert.match(result.detail, /no session bus/)
  assert.equal(runs.length, 0)
})

test('macOS falls back to osascript when terminal-notifier fails', async () => {
  const calls = []
  const events = []
  const notifier = createNotifier({
    config: { channel: 'macos', clickUrl: 'dsh://open', locale: 'en' },
    platform: 'darwin',
    macHelper: {
      kind: 'terminal-notifier',
      command: 'terminal-notifier',
      fallback: { kind: 'osascript', command: 'osascript', clickable: false },
    },
    run: async (command, args) => {
      calls.push({ command, args })
      if (command === 'terminal-notifier') {
        return { code: 1, stdout: '', stderr: 'not authorized', timedOut: false }
      }
      return { code: 0, stdout: '', stderr: '', timedOut: false }
    },
    fileLog: (event, data) => events.push({ event, data }),
  })
  const result = await notifier.dispatch({ title: 'T', body: 'B' }, { phase: 'complete' })
  assert.equal(calls.length, 2)
  assert.equal(calls[0].command, 'terminal-notifier')
  assert.equal(calls[1].command, 'osascript')
  assert.equal(calls[1].args[0], '-e')
  assert.equal(result.ok, true)
  assert.equal(result.mode, 'OSASCRIPT_FALLBACK')
  assert.equal(result.clickable, false)
  assert.equal(result.degraded, true)
  assert.ok(events.some((entry) => entry.event === 'notification.fallback'))
  const sent = events.find((entry) => entry.event === 'notification.sent')
  assert.equal(sent.data.mode, 'OSASCRIPT_FALLBACK')
})

test('Windows PowerShell lookup uses SystemRoot when PATH is stripped', () => {
  const expected = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
  assert.equal(resolveWindowsPowerShell({ SystemRoot: 'C:\\Windows', PATH: '' }, (candidate) => candidate === expected), expected)
  assert.equal(resolveWindowsPowerShell({ PATH: '' }, () => false), undefined)
  assert.equal(resolveEffectiveChannel('windows', 'win32', { PATH: '', SystemRoot: 'C:\\Missing' }), 'log')
})

test('Linux action listeners are bounded and retire a non-action waiter first', async () => {
  const children = []
  const events = []
  const notifier = createNotifier({
    config: { channel: 'linux', clickUrl: 'dsh://open', locale: 'en' },
    platform: 'linux',
    linuxClickMode: 'notify-send',
    linuxNotifySend: 'notify-send',
    actionStartGraceMs: 1,
    maxActiveWaiters: 2,
    spawn: () => {
      const child = fakeChild()
      children.push(child)
      return child
    },
    openUrl: async () => {},
    fileLog: (event, data) => events.push({ event, data }),
  })
  await notifier.dispatch({ title: 'approval', body: 'B' }, { phase: 'approval' })
  await notifier.dispatch({ title: 'step', body: 'B' }, { phase: 'step' })
  await notifier.dispatch({ title: 'complete', body: 'B' }, { phase: 'complete' })
  assert.equal(children.length, 3)
  assert.equal(children[0].killed, undefined, 'approval listener is kept')
  assert.equal(children[1].killed, true, 'the expendable step listener is retired')
  assert.equal(children[2].killed, undefined, 'the newest listener stays active')
  const retired = events.find((entry) => entry.event === 'notification.waiter.retired')
  assert.equal(retired.data.reason, 'waiter-cap')
  assert.equal(retired.data.phase, 'step')
  notifier.dispose()
  assert.equal(children[0].killed, true)
  assert.equal(children[2].killed, true)
})

test('notification click opener falls back from xdg-open to gio open', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'task-notifier-openers-'))
  try {
    writeFileSync(join(dir, 'xdg-open'), '')
    writeFileSync(join(dir, 'gio'), '')
    const runs = []
    const events = []
    const notifier = createNotifier({
      config: { channel: 'linux', clickUrl: 'dsh://open', locale: 'en' },
      platform: 'linux',
      env: { PATH: '' },
      extraDirs: [dir],
      linuxClickMode: 'notify-send',
      linuxNotifySend: 'notify-send',
      actionStartGraceMs: 1000,
      spawn: () => {
        const child = fakeChild()
        queueMicrotask(() => {
          child.stdout.emit('data', 'default\n')
          child.emit('close', 0)
        })
        return child
      },
      run: async (command, args) => {
        runs.push({ command, args })
        if (command.endsWith('xdg-open')) {
          return { code: 1, stdout: '', stderr: 'no handler', timedOut: false }
        }
        return { code: 0, stdout: '', stderr: '', timedOut: false }
      },
      fileLog: (event, data) => events.push({ event, data }),
    })
    await notifier.dispatch({ title: 'T', body: 'B' }, { phase: 'complete' })
    await new Promise((resolve) => setImmediate(resolve))
    assert.equal(runs.length, 2)
    assert.ok(runs[0].command.endsWith('xdg-open'))
    assert.deepEqual(runs[0].args, ['dsh://open'])
    assert.ok(runs[1].command.endsWith('gio'))
    assert.deepEqual(runs[1].args, ['open', 'dsh://open'])
    assert.ok(events.some((entry) => entry.event === 'notification.opened'))
    assert.equal(events.some((entry) => entry.event === 'notification.open.failed'), false)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})


test('a disposed notifier suppresses further dispatches without spawning', async () => {
  let runs = 0
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    run: async () => {
      runs += 1
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  notifier.dispose()
  const result = await notifier.dispatch({ title: 'T', body: 'B' })
  assert.equal(result.ok, false)
  assert.equal(result.detail, 'disposed')
  assert.equal(runs, 0)
})

test('dispose drains queued notifications without spawning helpers', async () => {
  let runs = 0
  let release = null
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    run: () => {
      runs += 1
      return new Promise((resolve) => {
        release = resolve
      })
    },
  })
  const first = notifier.dispatch({ title: 'first', body: 'B' })
  await new Promise((resolve) => setImmediate(resolve))
  const second = notifier.dispatch({ title: 'second', body: 'B' })
  const third = notifier.dispatch({ title: 'third', body: 'B' })
  notifier.dispose()
  const [secondResult, thirdResult] = await Promise.all([second, third])
  assert.equal(secondResult.detail, 'disposed')
  assert.equal(thirdResult.detail, 'disposed')
  assert.equal(runs, 1)
  release({ code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false })
  const firstResult = await first
  assert.equal(firstResult.ok, true)
})

test('NUL bytes in notification text are sanitized before reaching helpers', async () => {
  const seen = []
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    run: async (command, args, options) => {
      seen.push({ command, args, env: options?.env })
      return { code: 0, stdout: 'TOAST_OK', stderr: '', timedOut: false }
    },
  })
  const result = await notifier.dispatch({ title: 'a\u0000b', body: 'c\u0000d' })
  assert.equal(result.ok, true)
  assert.equal(seen[0].env.DSH_NOTIFY_TITLE, 'a b')
  assert.equal(seen[0].env.DSH_NOTIFY_BODY, 'c d')
})

test('windows dispatch without a PowerShell binary or injected runner falls back to the log channel', async () => {
  const logs = []
  const files = []
  const notifier = createNotifier({
    config: { channel: 'windows' },
    platform: 'win32',
    env: { PATH: '' },
    log: (level, message) => logs.push({ level, message }),
    fileLog: (kind, payload) => files.push({ kind, payload }),
  })
  const result = await notifier.dispatch({ title: 't', body: 'b' })
  assert.equal(result.ok, true)
  assert.equal(result.channel, 'log')
  assert.equal(result.detail, 'logged-fallback')
  assert.ok(logs.some(item => item.level === 'info' && item.message.includes('[notify/log] t :: b')))
  assert.ok(files.some(item => item.kind === 'notification.log' && item.payload.title === 't' && item.payload.body === 'b'))
  assert.ok(files.some(item => item.kind === 'notification.fallback-log' && item.payload.reason === 'no-powershell'))
})

test('win-toast.ps1 keeps protocol actions, raster artwork and a clickable balloon fallback', () => {
  const source = readFileSync(TOAST_SCRIPT_PATH, 'utf8')
  assert.match(source, /activationType=`"protocol`"/)
  assert.match(source, /DSH_NOTIFY_LAUNCH/)
  assert.match(source, /DSH_NOTIFY_ACTION/)
  assert.match(source, /BalloonTipClicked/)
  assert.match(source, /Start-Process -FilePath \$script:balloonLaunch/)
  assert.match(source, /ShowBalloonTip\(5000\)/)
  assert.match(source, /DSH_NOTIFY_DRY_RUN/)
  assert.match(source, /appLogoOverride only accepts raster images/)
  assert.equal(/[^\x00-\x7F]/.test(source), false, 'Windows PowerShell 5.1 must parse this script without a UTF-8 BOM')
})

test('win-toast.ps1 parses under Windows PowerShell', { skip: process.platform !== 'win32' }, () => {
  // Run in a throwaway directory and supply the basic Windows root variables:
  // a stripped environment can make PowerShell/CLR cache files relative to cwd.
  const workDir = mkdtempSync(join(tmpdir(), 'task-notifier-ps-'))
  try {
    const escaped = TOAST_SCRIPT_PATH.replace(/'/g, "''")
    const command = [
      '$errors = $null; $tokens = $null;',
      `[System.Management.Automation.Language.Parser]::ParseFile('${escaped}', [ref]$tokens, [ref]$errors) | Out-Null;`,
      'if ($errors.Count -gt 0) { $errors | ForEach-Object { [Console]::Error.WriteLine($_.Message) }; exit 1 }',
    ].join(' ')
    const env = { ...process.env }
    if (!env.SystemRoot) env.SystemRoot = 'C:\\Windows'
    if (!env.SystemDrive) env.SystemDrive = 'C:'
    if (!env.windir) env.windir = env.SystemRoot
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command], {
      encoding: 'utf8',
      timeout: 15_000,
      cwd: workDir,
      env,
    })
    assert.equal(result.status, 0, result.stderr || result.stdout)
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
})
test('win-toast.ps1 dry-run emits valid escaped protocol XML and raster-only artwork', { skip: process.platform !== 'win32' }, () => {
  const workDir = mkdtempSync(join(tmpdir(), 'task-notifier-toast-'))
  try {
    const env = { ...process.env }
    if (!env.SystemRoot) env.SystemRoot = 'C:\\Windows'
    if (!env.SystemDrive) env.SystemDrive = 'C:'
    if (!env.windir) env.windir = env.SystemRoot
    const png = fileURLToPath(new URL('../assets/icon.png', import.meta.url))
    const ico = fileURLToPath(new URL('../assets/tray.ico', import.meta.url))
    const first = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', TOAST_SCRIPT_PATH], {
      encoding: 'utf8',
      timeout: 15_000,
      cwd: workDir,
      env: {
        ...env,
        DSH_NOTIFY_DRY_RUN: '1',
        DSH_NOTIFY_TITLE: 'A & B <test>',
        DSH_NOTIFY_BODY: 'line1\nline2',
        DSH_NOTIFY_LAUNCH: 'dsh://open?a=1&b=2',
        DSH_NOTIFY_ACTION: 'Open & DSH',
        DSH_NOTIFY_SOUND: '1',
        DSH_NOTIFY_ICON: png,
      },
    })
    assert.equal(first.status, 0, first.stderr || first.stdout)
    assert.match(first.stdout, /TOAST_DRY_RUN_OK/)
    assert.match(first.stdout, /<toast activationType="protocol" launch="dsh:\/\/open\?a=1&amp;b=2">/)
    assert.match(first.stdout, /<text>A &amp; B &lt;test&gt;<\/text>/)
    assert.match(first.stdout, /<text>line1\r?\nline2<\/text>/)
    assert.match(first.stdout, /<action content="Open &amp; DSH" activationType="protocol" arguments="dsh:\/\/open\?a=1&amp;b=2"\/>/)
    assert.match(first.stdout, /<audio src="ms-winsoundevent:Notification.Reminder" loop="false"\/>/)
    assert.match(first.stdout, /<image placement="appLogoOverride" hint-crop="circle" src="file:\/\/\/.*assets\/icon\.png"\/>/)

    const second = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', TOAST_SCRIPT_PATH], {
      encoding: 'utf8',
      timeout: 15_000,
      cwd: workDir,
      env: {
        ...env,
        DSH_NOTIFY_DRY_RUN: '1',
        DSH_NOTIFY_TITLE: 'Plain',
        DSH_NOTIFY_BODY: 'No click',
        DSH_NOTIFY_LAUNCH: '',
        DSH_NOTIFY_ACTION: '',
        DSH_NOTIFY_SOUND: '0',
        DSH_NOTIFY_ICON: ico,
      },
    })
    assert.equal(second.status, 0, second.stderr || second.stdout)
    assert.match(second.stdout, /TOAST_DRY_RUN_OK/)
    assert.equal(second.stdout.includes('appLogoOverride'), false, 'ICO is not valid ToastGeneric artwork')
    assert.equal(second.stdout.includes('activationType="protocol"'), false)
    assert.equal(second.stdout.includes('<audio'), false)
  } finally {
    rmSync(workDir, { recursive: true, force: true })
  }
})
