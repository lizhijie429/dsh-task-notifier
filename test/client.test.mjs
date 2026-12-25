import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const CLIENT_PATH = new URL('../lib/client.js', import.meta.url)
const PACKAGE_NAME = '@lizhijie429/dsh-task-notifier'

/** Values created inside the vm context have their own prototypes; compare plain JSON. */
function plain(value) {
  return JSON.parse(JSON.stringify(value))
}

const READY_VALUE = {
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
  locale: 'auto',
  reminderMs: 60000,
  reminderMax: 5,
  actionSound: true,
  clickUrl: 'dsh://open',
  titleSessionLabel: true,
  privacyMode: false,
  titlePrefix: 'DSH',
  maxBodyChars: 240,
  includePreview: false,
  autoContinue: {
    enabled: true,
    message: '继续',
    maxAttempts: 3,
    cooldownMs: 5000,
    requireRetryExhausted: true,
    respectProviderRetryAfter: true,
    retryableCodes: ['EMPTY_RESPONSE', 'INVALID_TOOL_ARGUMENTS', 'RATE_LIMIT', 'SERVER', 'TIMEOUT', 'TRANSPORT'],
  },
}

/** Shared-form double with observable writes (mirrors the DSH ConfigForm face). */
function makeForm(options = {}) {
  const state = {
    status: 'ready',
    value: structuredClone(options.value ?? READY_VALUE),
    base: {},
    user: {},
    revision: options.revision ?? 3,
    writable: options.writable ?? true,
  }
  const calls = []
  const listeners = new Set()
  return {
    state,
    calls,
    getSnapshot: () => state,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    notify: () => { for (const listener of [...listeners]) listener() },
    mutate: async (ops, revision) => {
      calls.push({ ops, revision })
      if (options.accept === false) return false
      state.revision += 1
      return true
    },
  }
}

function loadClientBundle({ reactOverride, form = makeForm() } = {}) {
  let definition
  const localeRegistrations = []
  const slotRegistrations = []
  const whileServed = []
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
    configForms: {
      get: () => form,
      whileServed: (namespaces, register) => {
        whileServed.push([...namespaces])
        return register(new Set(namespaces))
      },
      describe: () => ({ ensure: async () => {} }),
    },
    slots: {
      inject: (_name, callback) => callback(),
      register: (options, component) => {
        const entry = { options, component }
        slotRegistrations.push(entry)
        return () => {
          const index = slotRegistrations.indexOf(entry)
          if (index !== -1) slotRegistrations.splice(index, 1)
        }
      },
    },
  }
  const sandbox = {
    URL,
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
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
  }
  const primitives = {
    Menu: function DshMenu() { return null },
    IconChevronDownOutlineRegular: function DshChevronDown() { return null },
  }
  const exported = definition.factory((id) => {
    if (id === 'react') return react
    if (id === '@deepseek-ai/dsh-client-ui-primitives/client') return primitives
    throw new Error(`unexpected require: ${id}`)
  })
  exported.apply(ctx)
  return { definition, exported, localeRegistrations, slotRegistrations, whileServed, form, primitives }
}

/** Render the settings section to a plain JSON tree (no DOM needed). */
function renderPage(form = makeForm()) {
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
  }
  const bundle = loadClientBundle({ reactOverride: react, form })
  const section = bundle.slotRegistrations.find((entry) => entry.options.name === 'settings.section')
  let element = section.component({ close: () => {} })
  while (element !== null && typeof element === 'object' && typeof element.type === 'function') {
    element = element.type(element.props)
  }
  return { rendered: JSON.stringify(element), ...bundle }
}

test('client bundle edits the Host entry through the shared ConfigForm', () => {
  const { definition, exported, localeRegistrations, slotRegistrations, whileServed } = loadClientBundle()
  assert.equal(definition.id, PACKAGE_NAME)
  assert.deepEqual([...exported.inject], ['slots', 'locale', 'configForms'])
  assert.deepEqual(whileServed, [['task-notifier']], 'the page follows its own Host namespace')
  assert.equal(localeRegistrations.length, 1)
  assert.equal(localeRegistrations[0].ns, 'task-notifier.settings')
  assert.ok(localeRegistrations[0].dictionaries.zh.nav)
  assert.ok(localeRegistrations[0].dictionaries.en.nav)
  // DSH's locale service stores a flat `key -> string` map: the nested copy
  // must reach it as dotted keys, otherwise every nested lookup returns the key.
  assert.equal(localeRegistrations[0].dictionaries.zh['sections.notifications'], '任务通知')
  assert.equal(localeRegistrations[0].dictionaries.en['sections.notifications'], 'Task notifications')
  assert.equal(localeRegistrations[0].dictionaries.zh['fields.autoContinue.enabled'], '启用自动继续')
  assert.equal(localeRegistrations[0].dictionaries.zh['fields.enabled'], '启用任务通知')
  assert.equal(
    localeRegistrations[0].dictionaries.zh['options.localeAuto'],
    '跟随 Host',
    'flat keys whose name contains a dot survive flattening',
  )

  const section = slotRegistrations.find((entry) => entry.options.name === 'settings.section')
  assert.ok(section, 'Settings section is registered')
  assert.equal(section.options.id, 'task-notifier')
  assert.equal(typeof section.options.label, 'function')
  assert.equal(section.options.label(), 'DSH 任务通知')

  const row = slotRegistrations.find((entry) => entry.options.name === 'plugins.row.config')
  assert.ok(row, 'Plugin-manager row page is registered')
  assert.equal(row.options.key, `${PACKAGE_NAME}#task-notifier`)

  const icon = slotRegistrations.find((entry) => entry.options.name === 'settings.section.icon')
  assert.ok(icon, 'Navigation icon is registered')
  assert.equal(icon.options.id, 'task-notifier', 'the icon id must match the section id')
  const renderedIcon = icon.component({ size: 22, active: true })
  assert.equal(renderedIcon.type, 'span')
  assert.equal(renderedIcon.props.style.width, 22)
  assert.equal(renderedIcon.props.style.opacity, undefined, 'the shell owns active/inactive icon colour')
  const iconHtml = renderedIcon.props.dangerouslySetInnerHTML.__html
  assert.match(iconHtml, /<svg/)
  assert.match(iconHtml, /viewBox="0 0 16 16"/)
  assert.match(iconHtml, /stroke="currentColor"/)
  assert.doesNotMatch(iconHtml, /linearGradient|fill="url\(/)
})

test('settings page styles use only published DSH theme tokens', () => {
  const source = readFileSync(CLIENT_PATH, 'utf8')
  const tokens = [...source.matchAll(/var\((--[a-z0-9-]+)/gi)].map((match) => match[1])
  assert.equal(tokens.length > 0, true, 'the page styles the controls with theme tokens')
  // `--ntf-tip-arrow` is the page-local arrow offset, not a theme value.
  const themeTokens = tokens.filter((token) => !token.startsWith('--ntf-'))
  assert.equal(themeTokens.length > 0, true)
  for (const token of themeTokens) {
    assert.match(token, /^--dsw-(?:alias|specific|radius)-/, `${token} is not a published DSH 0.3 theme token`)
  }
  // `--dsh-*` never existed in DSH 0.3; those names only ever resolved to the
  // fallback, which left the page light in dark mode.
  assert.equal(source.includes('--dsh-'), false)
})

test('settings cards follow the DSH General Settings surface and spacing', () => {
  const source = readFileSync(CLIENT_PATH, 'utf8')
  const card = source.match(/\.ntf-card \{[^}]*\}/)
  assert.ok(card, 'the page must style its section cards')
  assert.match(card[0], /border: 0\.5px solid var\(--dsw-alias-settings-card-stroke/)
  assert.match(card[0], /border-radius: var\(--dsw-radius-xl/)
  assert.match(card[0], /background: var\(--dsw-alias-settings-card-fill/)
  assert.match(card[0], /padding: 16px/)
  assert.equal(card[0].includes('border-radius: 14px'), false)
  const row = source.match(/\.ntf-row \{[^}]*\}/)
  assert.ok(row, 'the page must style its card rows')
  assert.match(row[0], /border-bottom: 0\.5px solid var\(--dsw-alias-border-l2/)
})

test('inputs and selects follow the DSH settings control styling', () => {
  const source = readFileSync(CLIENT_PATH, 'utf8')
  const input = source.match(/\.ntf-input \{[^}]*\}/)
  assert.ok(input, 'the page must style text inputs')
  assert.match(input[0], /border: 0\.5px solid var\(--dsw-alias-border-l4/)
  const select = source.match(/\.ntf-select \{[^}]*\}/)
  assert.ok(select, 'the page must style the select trigger')
  assert.match(select[0], /--dsw-alias-bg-module-platform/)
  assert.match(select[0], /border-radius: var\(--dsw-radius-md/)
  const control = source.match(/\.ntf-control \{[^}]*\}/)
  assert.ok(control, 'the page must lay out its field controls')
  assert.match(control[0], /display: flex/)
  assert.match(control[0], /justify-content: flex-end/)
})

test('select popups use the shared DSH Menu primitive, not a native select', () => {
  const source = readFileSync(CLIENT_PATH, 'utf8')
  assert.match(source, /require\("@deepseek-ai\/dsh-client-ui-primitives\/client"\)/)
  assert.match(source, /h\(\s*Menu,/)
  assert.match(source, /selectedId: value/)
  assert.match(source, /"aria-haspopup": "menu"/)
  assert.doesNotMatch(source, /select\.ntf-input/)
  const hover = source.match(/\.ntf-select:hover:not\(:disabled\) \{[^}]*\}/)
  assert.ok(hover, 'the page must style the select hover state')
  assert.match(hover[0], /--dsw-alias-interactive-bg-hover/)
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

test('field hints render as focusable label tooltips backed by aria-describedby', () => {
  const { rendered } = renderPage()
  // The info affordance is a real button: focusable by keyboard, named for
  // screen readers, and describing the same hint text as the control.
  assert.match(rendered, /"type":"button","className":"ntf-info"/)
  assert.match(rendered, /"aria-label":"字段说明"/)
  assert.match(rendered, /"aria-describedby":"task-notifier-autoContinue-retryableCodes-hint"/)
  assert.match(rendered, /"aria-describedby":"task-notifier-clickUrlText-hint"/)
  // The opt-in settings entry explanation uses the same label tooltip
  // instead of a persistent hint line under its checkbox.
  assert.match(rendered, /"aria-describedby":"task-notifier-showInSettings-hint"/)
  assert.match(
    rendered,
    /"className":"ntf-tip","id":"task-notifier-showInSettings-hint","role":"tooltip"/,
  )
  assert.equal(rendered.includes('"className":"ntf-hint"'), false)
  assert.match(rendered, /terminal-notifier/)
  assert.match(rendered, /"aria-expanded":"false"/)
  assert.match(
    rendered,
    /"className":"ntf-tip","id":"task-notifier-autoContinue-retryableCodes-hint","role":"tooltip"/,
  )
  // The bubble is fixed and script-placed: an absolutely positioned bubble
  // inside the settings scroll pane is clipped as soon as the hint is wide.
  assert.match(rendered, /\.ntf-tip \{ position: fixed/)
  assert.match(rendered, /\.ntf-tip\[data-open\]/)
  assert.match(rendered, /\.ntf-tip\[data-placement/)
  assert.doesNotMatch(rendered, /\.ntf-info:hover \.ntf-tip/)
})

test('a hint bubble is clamped to the viewport and flips below its button', () => {
  const { exported } = loadClientBundle()
  const { tipPlacement } = exported.__settings
  const viewport = { width: 800, height: 600 }

  // A wide hint on a button near the left edge: centring it on the button would
  // push it past the pane edge, which used to cut the text off.
  assert.deepEqual(plain(tipPlacement({ top: 240, bottom: 258, left: 40, width: 18 }, { width: 280, height: 54 }, viewport)), {
    left: 8,
    top: 176,
    placement: 'above',
    arrow: 41,
  })
  // Near the right edge it moves left instead of overflowing the window.
  assert.equal(
    tipPlacement({ top: 240, bottom: 258, left: 760, width: 18 }, { width: 280, height: 54 }, viewport).left,
    viewport.width - 280 - 8,
  )
  // The first row of a card has no room above the button, so the bubble flips
  // below it rather than being clipped at the top of the pane.
  const flipped = tipPlacement({ top: 10, bottom: 28, left: 300, width: 18 }, { width: 280, height: 54 }, viewport)
  assert.equal(flipped.placement, 'below')
  assert.equal(flipped.top, 38)
  // A window narrower than the bubble shrinks the placement box instead of
  // letting the bubble run off-screen.
  const narrow = tipPlacement({ top: 240, bottom: 258, left: 100, width: 18 }, { width: 280, height: 54 }, {
    width: 200,
    height: 600,
  })
  assert.equal(narrow.left, 8)
  assert.ok(narrow.arrow >= 14 && narrow.arrow <= 200 - 8 - 14)
})

test('the page reports changes against the loaded snapshot', () => {
  const { exported } = loadClientBundle()
  const { toDraft, countChanges, same } = exported.__settings
  const base = toDraft(READY_VALUE)
  assert.equal(countChanges(base, base), 0)
  const edited = { ...base, titlePrefix: 'DSH 2' }
  assert.equal(countChanges(edited, base), 1)
  const nested = { ...base, autoContinue: { ...base.autoContinue, enabled: false } }
  assert.equal(countChanges(nested, base), 1)
  const master = { ...base, enabled: false }
  assert.equal(countChanges(master, base), 1)
  assert.equal(same(base, toDraft(READY_VALUE)), true)
})

test('the draft keeps auto as a locale value instead of resolving it', () => {
  const { exported } = loadClientBundle()
  const { toDraft, buildConfig } = exported.__settings
  const draft = toDraft(READY_VALUE)
  assert.equal(draft.locale, 'auto')
  assert.equal(buildConfig(draft, (key) => key).locale, 'auto')
})

test('title prefix length and click targets are validated before saving', () => {
  const { exported } = loadClientBundle()
  const { toDraft, buildConfig } = exported.__settings
  const draft = toDraft(READY_VALUE)
  draft.titlePrefix = 'x'.repeat(61)
  assert.throws(() => buildConfig(draft, (key) => key), /titleTooLong/)

  draft.titlePrefix = 'DSH'
  draft.clickEnabled = true
  draft.clickUrlText = 'http:'
  assert.throws(() => buildConfig(draft, (key) => key), /invalidUrl/)
  draft.clickUrlText = 'mailto:user@example.invalid'
  assert.throws(() => buildConfig(draft, (key) => key), /invalidUrl/)
  for (const target of ['dsh://open', 'https://example.invalid/path', 'http://127.0.0.1:8080/x']) {
    draft.clickUrlText = target
    assert.equal(buildConfig(draft, (key) => key).clickUrl, target)
  }
})
test('an empty number field is rejected instead of silently saving zero', () => {
  const { exported } = loadClientBundle()
  const { toDraft, buildConfig } = exported.__settings
  const draft = toDraft(READY_VALUE)
  // `Number('') === 0` would pass `reminderMs`'s 0 lower bound without this.
  draft.reminderMs = ''
  assert.throws(() => buildConfig(draft, (key) => key), /required/)
})

test('a save submits only the changed fields as atomic set operations', async () => {
  const { exported } = loadClientBundle()
  const { toDraft, saveDraft } = exported.__settings
  const form = makeForm()
  const draft = toDraft(form.state.value)
  draft.reminderMs = '120000'
  draft.autoContinue.requireRetryExhausted = false
  draft.clickEnabled = false

  const result = await saveDraft(form, draft, form.state.value, form.state.revision, (key) => key)
  assert.equal(result.kind, 'saved')
  assert.equal(form.calls.length, 1)
  assert.equal(form.calls[0].revision, 3, 'the mutation carries the revision it was read at')
  const ops = form.calls[0].ops
  assert.deepEqual(plain(ops), [
    { op: 'set', path: ['reminderMs'], value: 120000 },
    { op: 'set', path: ['clickUrl'], value: false },
    { op: 'set', path: ['autoContinue', 'requireRetryExhausted'], value: false },
  ])
})

test('an unchanged draft produces no write', async () => {
  const { exported } = loadClientBundle()
  const { toDraft, saveDraft } = exported.__settings
  const form = makeForm()
  const draft = toDraft(form.state.value)
  const result = await saveDraft(form, draft, form.state.value, form.state.revision, (key) => key)
  assert.equal(result.kind, 'noChanges')
  assert.deepEqual(plain(result.ops), [])
  assert.equal(form.calls.length, 0)
})

test('a refused mutation reports a conflict and the form keeps its draft', async () => {
  const { exported } = loadClientBundle({ form: makeForm({ accept: false }) })
  const { toDraft, saveDraft, adoptDraft } = exported.__settings
  const form = makeForm({ accept: false })
  const draft = toDraft(form.state.value)
  draft.titlePrefix = 'Work'
  const result = await saveDraft(form, draft, form.state.value, form.state.revision, (key) => key)
  assert.equal(result.kind, 'conflict')
  // A local draft that differs from its base survives a snapshot refresh, so
  // the user's input is never overwritten by the reload.
  const edit = { draft, base: toDraft(form.state.value) }
  const refreshed = { ...toDraft(form.state.value), titlePrefix: 'Remote' }
  assert.equal(adoptDraft(edit, refreshed), edit)
  // An untouched draft adopts the refreshed values.
  const untouched = adoptDraft({ draft: toDraft(form.state.value), base: toDraft(form.state.value) }, refreshed)
  assert.deepEqual(plain(untouched), { draft: plain(refreshed), base: plain(refreshed) })
  assert.equal(adoptDraft(null, refreshed).draft, refreshed)
  assert.equal(adoptDraft(null, null), null)
})

test('restore defaults unsets every editable field and nothing else', async () => {
  const { exported } = loadClientBundle()
  const { unsetOps, resetToDefaults, EDITABLE_PATHS } = exported.__settings
  const ops = unsetOps()
  assert.equal(ops.length, EDITABLE_PATHS.length)
  assert.ok(ops.every((op) => op.op === 'unset' && Array.isArray(op.path) && op.path.length > 0))
  const paths = ops.map((op) => op.path.join('.'))
  assert.ok(paths.includes('enabled'))
  assert.ok(paths.includes('autoContinue.message'))
  assert.ok(paths.includes('autoContinue.retryableCodes'))
  // Mount-time options are profile keys, not form fields.
  for (const path of ['channel', 'windowsAppId', 'windowsAppName', 'logFile']) {
    assert.equal(paths.includes(path), false, `${path} is not a form field`)
  }
  const form = makeForm()
  assert.equal((await resetToDefaults(form)).kind, 'saved')
  assert.deepEqual(plain(form.calls[0].ops), plain(ops))
})

test('the ready page renders the master switch, cards and controls', () => {
  const { exported, slotRegistrations } = loadClientBundle()
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
  }
  const withReact = loadClientBundle({ reactOverride: react })
  assert.equal(typeof exported.__settings.toDraft, 'function')
  assert.equal(typeof withReact.exported.__settings.diffOps, 'function')

  const section = withReact.slotRegistrations.find((entry) => entry.options.name === 'settings.section')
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
  assert.match(rendered, /"value":"1000"/)
  assert.match(rendered, /"min":0/)
  // The master switch sits on its own card above the notification cards.
  assert.match(rendered, /总开关/)
  assert.match(rendered, /"id":"task-notifier-enabled"/)
  // Mount-time options are no longer settings fields.
  assert.doesNotMatch(rendered, /task-notifier-channel/)
  assert.doesNotMatch(rendered, /task-notifier-logFile/)
  assert.equal((rendered.match(/"className":"ntf-card"/g) ?? []).length >= 5, true)
})

test('a disabled form explains the master switch state', () => {
  const value = { ...structuredClone(READY_VALUE), enabled: false }
  const react = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
  }
  const { slotRegistrations } = loadClientBundle({ reactOverride: react, form: makeForm({ value }) })
  const section = slotRegistrations.find((entry) => entry.options.name === 'settings.section')
  let element = section.component({ close: () => {} })
  while (element !== null && typeof element === 'object' && typeof element.type === 'function') {
    element = element.type(element.props)
  }
  const rendered = JSON.stringify(element)
  assert.match(rendered, /已停用/)
})

test('DSH Settings entry follows showInSettings and defaults on for task notifications', () => {
  const hidden = loadClientBundle({ form: makeForm({ value: { ...READY_VALUE, showInSettings: false } }) })
  assert.equal(hidden.slotRegistrations.some((entry) => entry.options.name === 'settings.section'), false)
  assert.equal(hidden.slotRegistrations.some((entry) => entry.options.name === 'settings.section.icon'), false)
  assert.ok(hidden.slotRegistrations.some((entry) => entry.options.name === 'plugins.row.config'))

  hidden.form.state.value = { ...READY_VALUE, showInSettings: true }
  hidden.form.notify()
  assert.ok(hidden.slotRegistrations.some((entry) => entry.options.name === 'settings.section'))
  assert.ok(hidden.slotRegistrations.some((entry) => entry.options.name === 'settings.section.icon'))

  hidden.form.state.value = { ...READY_VALUE, showInSettings: false }
  hidden.form.notify()
  assert.equal(hidden.slotRegistrations.some((entry) => entry.options.name === 'settings.section'), false)
  assert.ok(hidden.slotRegistrations.some((entry) => entry.options.name === 'plugins.row.config'))
})
