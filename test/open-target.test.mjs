import assert from 'node:assert/strict'
import { test } from 'node:test'
import fs from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import os from 'node:os'
import path from 'node:path'
import {
  buildNotifySendArgs,
  buildTerminalNotifierArgs,
  detectNotificationDaemonActions,
  detectNotifySendActions,
  escapeTerminalNotifierValue,
  findExecutable,
  isOpenableUrl,
  resolveLinuxClickMode,
  resolveLinuxNotificationHelpers,
  resolveMacOSNotificationHelper,
  resolveOpenCommand,
  resolveOpenCommands,
} from '../lib/open-target.mjs'

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'task-notifier-open-'))
  try {
    return fn(dir)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

function touch(dir, name, content = '') {
  const file = path.join(dir, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
  return file
}

test('only dsh, http and https click targets reach an OS opener', () => {
  for (const url of ['dsh://open', 'dsh://open/', 'http://127.0.0.1:8080/x', 'https://example.invalid/a?b=1']) {
    assert.equal(isOpenableUrl(url), true, url)
  }
  for (const value of ['', '   ', 'file:///etc/passwd', 'javascript:alert(1)', 'mailto:a@example.invalid', 'not a url', null, 42]) {
    assert.equal(isOpenableUrl(value), false, String(value))
  }
})

test('findExecutable searches PATH, extra directories and Windows PATHEXT without executing', () => {
  withTempDir((dir) => {
    const unix = touch(dir, 'helper')
    assert.equal(findExecutable('helper', { PATH: '' }, 'linux', [dir]), unix)
    assert.equal(findExecutable('helper', { PATH: '' }, 'linux', [dir]), unix)

    const cmd = touch(dir, 'tool.CMD')
    assert.equal(
      findExecutable('tool', { PATH: dir, PATHEXT: '.CMD;.EXE' }, 'win32'),
      cmd,
    )
    assert.equal(findExecutable('missing', { PATH: dir }, 'linux'), undefined)
  })
})

test('macOS prefers terminal-notifier, keeps an osascript fallback, and reports non-clickable fallback', () => {
  withTempDir((dir) => {
    const terminal = touch(dir, 'terminal-notifier')
    const osascript = touch(dir, 'osascript')
    const preferred = resolveMacOSNotificationHelper({ PATH: '', HOME: '' }, { extraDirs: [dir] })
    assert.equal(preferred.kind, 'terminal-notifier')
    assert.equal(preferred.command, terminal)
    assert.equal(preferred.clickable, true)
    assert.deepEqual(preferred.fallback, { kind: 'osascript', command: osascript, clickable: false })

    fs.rmSync(terminal)
    const fallback = resolveMacOSNotificationHelper({ PATH: '', HOME: '' }, { extraDirs: [dir] })
    assert.deepEqual(fallback, { kind: 'osascript', command: osascript, clickable: false })

    assert.deepEqual(
      resolveMacOSNotificationHelper({}, { existsSync: () => false, appDirs: [] }),
      { kind: 'none', clickable: false },
    )
  })
})

test('macOS helper also discovers terminal-notifier inside an app bundle', () => {
  withTempDir((dir) => {
    const bundle = path.join(dir, 'terminal-notifier.app', 'Contents', 'MacOS', 'terminal-notifier')
    const helper = resolveMacOSNotificationHelper(
      { HOME: '' },
      { appDirs: [dir], existsSync: (candidate) => candidate === bundle },
    )
    assert.deepEqual(helper, { kind: 'terminal-notifier', command: bundle, clickable: true })
  })
})

test('terminal-notifier arguments escape property-list prefixes and carry -open', () => {
  assert.equal(escapeTerminalNotifierValue('[Build] done'), '\\[Build] done')
  assert.equal(escapeTerminalNotifierValue('normal title'), 'normal title')
  assert.equal(escapeTerminalNotifierValue(''), '')

  const args = buildTerminalNotifierArgs('[Title]', '(Body)', { sound: true, clickUrl: 'dsh://open' })
  assert.deepEqual(args, [
    '-title',
    '\\[Title]',
    '-message',
    '\\(Body)',
    '-sound',
    'Glass',
    '-open',
    'dsh://open',
  ])
  assert.equal(buildTerminalNotifierArgs('t', 'b', { clickUrl: '' }).includes('-open'), false)
})

test('notify-send argument builder preserves plain behavior and adds an action safely', () => {
  assert.deepEqual(
    buildNotifySendArgs({ appName: 'DSH', title: '-title', body: 'body' }),
    ['-a', 'DSH', '--', '-title', 'body'],
  )
  assert.deepEqual(
    buildNotifySendArgs({
      appName: 'MyPrefix',
      iconPath: '/tmp/icon.png',
      title: ' t ',
      body: ' b ',
      urgency: 'critical',
      actionLabel: 'Open DSH',
    }),
    ['-a', 'MyPrefix', '-i', '/tmp/icon.png', '-u', 'critical', '-A', 'default=Open DSH', '--', ' t ', ' b '],
  )
})

test('notify-send action capability detection reads --help output, not a version guess', () => {
  const modern = detectNotifySendActions('notify-send', {}, () => ({
    stdout: 'Usage:\n  -A, --action=[NAME=]Text...  Specifies the actions\n',
    stderr: '',
  }))
  assert.equal(modern, true)
  const old = detectNotifySendActions('notify-send', {}, () => ({
    stdout: 'Usage:\n  -a, --app-name=APP_NAME\n  -u, --urgency=LEVEL\n',
    stderr: '',
  }))
  assert.equal(old, false)
  assert.equal(detectNotifySendActions('', {}, () => ({ stdout: '-A', stderr: '' })), false)
  assert.equal(
    detectNotifySendActions('notify-send', {}, () => {
      throw new Error('spawn failed')
    }),
    false,
  )
})

test('Linux click mode prefers notify-send -A, then the gjs fallback, then plain notify-send', () => {
  withTempDir((dir) => {
    touch(dir, 'notify-send')
    touch(dir, 'gjs')
    const onlyTemp = (candidate) => candidate.startsWith(dir) && fs.existsSync(candidate)
    assert.equal(resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: true, existsSync: onlyTemp }), 'notify-send')
    assert.equal(resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: false, existsSync: onlyTemp }), 'gjs')
    assert.equal(resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], mode: 'plain', notifySendActions: true, existsSync: onlyTemp }), 'plain')

    fs.rmSync(path.join(dir, 'gjs'))
    assert.equal(resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: false, existsSync: onlyTemp }), 'plain')
  })
})

test('Linux daemon capability probe falls back to plain notify-send without actions', () => {
  withTempDir((dir) => {
    touch(dir, 'notify-send')
    touch(dir, 'gjs')
    touch(dir, 'gdbus')
    const onlyTemp = (candidate) => candidate.startsWith(dir) && fs.existsSync(candidate)
    const noActions = () => ({ status: 0, stdout: "(['body', 'icon-static'],)\n", stderr: '' })
    assert.equal(
      detectNotificationDaemonActions({ PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp, spawnSyncFn: noActions }),
      false,
    )
    assert.equal(
      resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: true, existsSync: onlyTemp, spawnSyncFn: noActions }),
      'plain',
    )
    assert.equal(
      resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: false, existsSync: onlyTemp, spawnSyncFn: noActions }),
      'plain',
    )
    const withActions = () => ({ status: 0, stdout: "(['actions', 'body'],)\n", stderr: '' })
    assert.equal(
      resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: true, existsSync: onlyTemp, spawnSyncFn: withActions }),
      'notify-send',
    )
    const probeFails = () => ({ status: 1, stdout: '', stderr: 'no session bus' })
    assert.equal(
      resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: true, existsSync: onlyTemp, spawnSyncFn: probeFails }),
      'notify-send',
    )
    assert.equal(resolveLinuxClickMode({ PATH: '' }, { extraDirs: [dir], notifySendActions: true, daemonActions: false, existsSync: onlyTemp }), 'plain')
  })
})

test('Linux helper resolution honors extra directories and reports notify-send plus gjs', () => {
  withTempDir((dir) => {
    const notifySend = touch(dir, 'notify-send')
    const gjs = touch(dir, 'gjs')
    assert.deepEqual(resolveLinuxNotificationHelpers({ PATH: '' }, { extraDirs: [dir] }), { notifySend, gjs })
  })
})

test('the gjs fallback subscribes before Notify and prints the default action', () => {
  const source = fs.readFileSync(new URL('../lib/linux-notify-gjs.js', import.meta.url), 'utf8')
  assert.match(source, /Gio\.bus_get_sync\(Gio\.BusType\.SESSION/)
  assert.match(source, /'ActionInvoked'/)
  assert.match(source, /'NotificationClosed'/)
  assert.match(source, /connection\.call_sync\(/)
  assert.match(source, /new GLib\.Variant\('\(susssasa\{sv\}i\)'/)
  assert.match(source, /print\('default'\)/)
  assert.ok(source.indexOf('signal_subscribe(') < source.indexOf('call_sync('), 'subscribe before Notify to avoid a click race')
  assert.equal(source.includes('gdbus'), false, 'GNOME sends ActionInvoked unicast to the Notify caller; gdbus cannot receive it')
  const syntax = spawnSync(process.execPath, ['--check', fileURLToPath(new URL('../lib/linux-notify-gjs.js', import.meta.url))], {
    encoding: 'utf8',
  })
  assert.equal(syntax.status, 0, syntax.stderr)
})

test('resolveOpenCommand uses the native URL opener and refuses non-openable URLs', () => {
  withTempDir((dir) => {
    const xdgOpen = touch(dir, 'xdg-open')
    const onlyTemp = (candidate) => candidate.startsWith(dir) && fs.existsSync(candidate)
    assert.deepEqual(resolveOpenCommand('dsh://open', 'linux', { PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp }), {
      command: xdgOpen,
      args: ['dsh://open'],
    })

    fs.rmSync(xdgOpen)
    const gio = touch(dir, 'gio')
    assert.deepEqual(resolveOpenCommand('https://example.invalid/x', 'linux', { PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp }), {
      command: gio,
      args: ['open', 'https://example.invalid/x'],
    })

    assert.equal(resolveOpenCommand('file:///etc/passwd', 'linux', { PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp }), null)

    const open = touch(dir, 'open')
    assert.deepEqual(resolveOpenCommand('dsh://open', 'darwin', { PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp }), {
      command: open,
      args: ['dsh://open'],
    })
    assert.equal(resolveOpenCommand('dsh://open', 'win32', { PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp }), null)

    touch(dir, 'xdg-open')
    touch(dir, 'gio')
    touch(dir, 'sensible-browser')
    const web = resolveOpenCommands('https://example.invalid/x', 'linux', { PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp })
    assert.deepEqual(web.map((item) => path.basename(item.command)), ['xdg-open', 'gio', 'sensible-browser'])
    const scheme = resolveOpenCommands('dsh://open', 'linux', { PATH: '' }, { extraDirs: [dir], existsSync: onlyTemp })
    assert.deepEqual(scheme.map((item) => path.basename(item.command)), ['xdg-open', 'gio'])
  })
})
