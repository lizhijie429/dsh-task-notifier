import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const CLIENT_PATH = new URL('../lib/client.js', import.meta.url)
const PACKAGE_NAME = '@lizhijie429/dsh-task-notifier'

function makeForm() {
  const state = {
    status: 'ready',
    value: {
      notifyOnStart: false,
      titlePrefix: 'DSH',
      clickUrl: 'dsh://open',
      autoContinue: { enabled: true, message: '继续', maxAttempts: 3, cooldownMs: 5000 },
    },
    user: {},
    revision: 3,
    writable: true,
  }
  return {
    getSnapshot: () => state,
    subscribe: () => () => {},
    mutate: async () => true,
  }
}

function loadClientBundle(reactOverride) {
  let definition
  const localeRegistrations = []
  const slotRegistrations = []
  const form = makeForm()
  const ctx = {
    effect: (callback) => {
      const disposer = callback()
      return typeof disposer === 'function' ? disposer : () => {}
    },
    locale: {
      bind: () => (key) => key,
      register: (ns, dictionaries) => {
        localeRegistrations.push({ ns, dictionaries })
        return () => {}
      },
    },
    configForms: { get: () => form },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        slotRegistrations.push({ options, component })
        return () => {}
      },
    },
  }
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load: (value) => {
          definition = value
        },
      },
    },
    console,
  }
  vm.createContext(sandbox)
  vm.runInContext(readFileSync(CLIENT_PATH, 'utf8'), sandbox, { filename: 'client.js' })
  assert.ok(definition, 'the bundle registers a module definition')
  const react = reactOverride ?? {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useCallback: (callback) => callback,
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
  }
  const exported = definition.factory((id) => {
    assert.equal(id, 'react')
    return react
  })
  exported.apply(ctx)
  return { definition, exported, localeRegistrations, slotRegistrations }
}

test('client bundle registers the settings section and row config page', () => {
  const { definition, exported, localeRegistrations, slotRegistrations } = loadClientBundle()
  assert.equal(definition.id, PACKAGE_NAME)
  assert.deepEqual([...exported.inject], ['slots', 'locale'])
  assert.equal(localeRegistrations.length, 1)
  assert.equal(localeRegistrations[0].ns, 'task-notifier.settings')
  assert.ok(localeRegistrations[0].dictionaries.zh.nav)
  assert.ok(localeRegistrations[0].dictionaries.en.nav)
  // DSH's locale service stores a flat `key -> string` map: the nested copy
  // must reach it as dotted keys, otherwise every nested lookup returns the key.
  assert.equal(localeRegistrations[0].dictionaries.zh['sections.notifications'], '任务通知')
  assert.equal(localeRegistrations[0].dictionaries.en['sections.notifications'], 'Task notifications')
  assert.equal(localeRegistrations[0].dictionaries.zh['fields.autoContinue.enabled'], '启用自动继续')
  assert.equal(
    localeRegistrations[0].dictionaries.zh['options.localeAuto'],
    '跟随 Host',
    'flat keys whose name contains a dot survive flattening',
  )

  const section = slotRegistrations.find((entry) => entry.options.name === 'settings.section')
  assert.ok(section, 'Settings section is registered')
  assert.equal(section.options.id, 'task-notifier')
  assert.equal(typeof section.options.label, 'function')
  assert.equal(section.options.label(), '任务通知')

  const row = slotRegistrations.find((entry) => entry.options.name === 'plugins.row.config')
  assert.ok(row, 'Plugin-manager row page is registered')
  assert.equal(row.options.key, `${PACKAGE_NAME}#task-notifier`)
})

test('settings page styles use only published DSH alias theme tokens', () => {
  const source = readFileSync(CLIENT_PATH, 'utf8')
  const tokens = [...source.matchAll(/var\((--[a-z0-9-]+)/gi)].map((match) => match[1])
  assert.equal(tokens.length > 0, true, 'the page styles the controls with theme tokens')
  for (const token of tokens) {
    assert.match(token, /^--dsw-alias-/, `${token} is not a published DSH 0.3 theme token`)
  }
  // `--dsh-*` never existed in DSH 0.3; those names only ever resolved to the
  // fallback, which left the page light in dark mode.
  assert.equal(source.includes('--dsh-'), false)
})

test('the settings cards stack one block per row inside the narrow settings panel', () => {
  const source = readFileSync(CLIENT_PATH, 'utf8')
  const grid = source.match(/\.ntf-grid \{[^}]*\}/)
  assert.ok(grid, 'the page must ship its card-grid rule')
  // The settings panel gives the page roughly 580px while the viewport stays
  // wide, so a width media query never collapses the grid: two columns squeezed
  // every label column down to a vertical string of single characters.
  assert.match(grid[0], /grid-template-columns: minmax\(0, 1fr\)/)
  assert.equal(grid[0].includes('repeat(2'), false)
})

test('the page reports changes against the loaded snapshot', () => {
  const { exported } = loadClientBundle()
  const { toDraft, countChanges, same } = exported.__settings
  const base = toDraft({
    notifyOnStart: false,
    titlePrefix: 'DSH',
    clickUrl: 'dsh://open',
    autoContinue: { enabled: true, message: '继续', maxAttempts: 3, cooldownMs: 5000 },
  })
  assert.equal(countChanges(base, base), 0)
  const edited = { ...base, titlePrefix: 'DSH 2' }
  assert.equal(countChanges(edited, base), 1)
  const nested = { ...base, autoContinue: { ...base.autoContinue, enabled: false } }
  assert.equal(countChanges(nested, base), 1)
  assert.equal(same(base, toDraft({ titlePrefix: 'DSH', clickUrl: 'dsh://open' })), true)
})

test('an empty number field is rejected instead of silently saving zero', () => {
  const { exported } = loadClientBundle()
  const { toDraft, buildConfig } = exported.__settings
  const draft = toDraft({
    titlePrefix: 'DSH',
    clickUrl: 'dsh://open',
    autoContinue: { enabled: true, message: '继续', maxAttempts: 3, cooldownMs: 5000 },
  })
  // `Number('') === 0` would pass `reminderMs`'s 0 lower bound without this.
  draft.reminderMs = ''
  assert.throws(() => buildConfig(draft, (key) => key), /required/)
})

test('the ready page renders the grouped cards and every control', () => {
  const fixture = {
    notifyOnStart: true,
    notifyOnComplete: false,
    notifyOnError: true,
    notifyOnAbort: false,
    notifyOnStep: false,
    notifySubagents: true,
    notifyOnApproval: true,
    approvalGraceMs: 1500,
    notifyOnQuestion: true,
    questionGraceMs: 2000,
    locale: 'zh',
    reminderMs: 30000,
    reminderMax: 3,
    actionSound: false,
    clickUrl: 'dsh://open',
    titleSessionLabel: true,
    privacyMode: false,
    channel: 'auto',
    titlePrefix: 'DSH',
    windowsAppId: 'DSH.TaskNotifier',
    windowsAppName: 'DSH',
    maxBodyChars: 200,
    includePreview: false,
    autoContinue: {
      enabled: true,
      message: '继续',
      maxAttempts: 2,
      cooldownMs: 4000,
      requireRetryExhausted: true,
      respectProviderRetryAfter: true,
      retryableCodes: ['TIMEOUT'],
    },
  }

  // Load once to learn the draft shape, then re-load with queued hook values.
  const first = loadClientBundle()
  const draft = first.exported.__settings.toDraft(fixture)
  const queued = [
    { status: 'ready', value: fixture, revision: 1, writable: true },
    draft,
    false,
    null,
  ]
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: () => [queued.shift(), () => {}],
    useEffect: () => {},
  }
  const { exported, slotRegistrations } = loadClientBundle(react)
  assert.equal(typeof exported.__settings.toDraft, 'function')

  const section = slotRegistrations.find((entry) => entry.options.name === 'settings.section')
  let element = section.component({ close: () => {} })
  while (element !== null && typeof element === 'object' && typeof element.type === 'function') {
    element = element.type(element.props)
  }
  const rendered = JSON.stringify(element)
  assert.match(rendered, /ntf-grid/)
  assert.match(rendered, /ntf-card-title/)
  assert.match(rendered, /ntf-row-label/)
  assert.match(rendered, /ntf-button--primary/)
  assert.match(rendered, /任务通知/)
  assert.match(rendered, /"value":"1500"/)
  assert.match(rendered, /"min":0/)
  assert.equal((rendered.match(/"className":"ntf-card"/g) ?? []).length >= 6, true)
  // Rows that carry an explanation show a label tooltip instead of a hint line.
  assert.match(rendered, /"className":"ntf-tip","id":"task-notifier-logFile-hint"/)
  assert.match(rendered, /"aria-describedby":"task-notifier-logFile-hint"/)
})
