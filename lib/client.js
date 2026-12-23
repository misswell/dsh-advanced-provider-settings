window.__ModuleLoader__.load({id: "dsh-workspace-extensions", factory: require => {
const react = require('react')
const _deepseek_ai_dsh_client_store = require('@deepseek-ai/dsh-client-store')
// Match the visibility rules of DSH's workspace sidebar.
function orderGroups(items, summaries, archivedIds, filter, lift) {
  const archived = new Set(archivedIds)
  const ranks = items.map(({ sessionIds }) => {
    let rank = -Infinity
    for (const id of sessionIds) {
      const s = summaries[id]
      if (!s || s.blank || s.origin === 'subagent' || s.origin === 'side') continue
      if (filter === 'default' && archived.has(id)) continue
      if (filter === 'only' && !archived.has(id)) continue
      if (Number.isFinite(s.updatedAt)) rank = Math.max(rank, s.updatedAt)
    }
    return rank
  })
  if (lift) {
    const paths = items.map(({path}) => path.replaceAll('\\', '/').replace(/\/+$/, ''))
    const byPath = new Map(paths.map((path, i) => [path, i]))
    for (const [i, path] of paths.entries()) {
      for (let end = path.lastIndexOf('/'); end >= 0; end = path.lastIndexOf('/', end - 1)) {
        const parent = byPath.get(path.slice(0, end))
        if (parent !== undefined) ranks[parent] = Math.max(ranks[parent], ranks[i])
        if (end === 0) break
      }
    }
  }
  return items.map((item, i) => ({ item, rank: ranks[i] }))
    .sort((a,b) => a.rank === b.rank ? 0 : b.rank - a.rank)
    .map(({item}) => item)
}

// Keep the original slot, child declarations, store, services and React component.
// Adapt only the list passed to the sidebar. DSH rc.4 exposes live slot entries.
function installSidebar(ctx, config) {
  const key = 'sidebar.workspaces'
  const slots = ctx.slots
  if (!slots.entries || !slots.subscribe) return
  ctx.effect(() => {
    let current
    let undo = () => {}
    const refresh = () => {
      const entry = slots.entries(key).find(e => e.module === '@deepseek-ai/dsh-client-ui-workspace')
      if (entry === current) return
      undo()
      current = entry
      if (!entry || typeof entry.component !== 'function' ||
          !Object.getOwnPropertyDescriptor(entry, 'component')?.writable) return
      const Browser = entry.component
      const listeners = new Set()
      let active = true
      const enabled = () => active && config?.workspaceRecencySort?.getSnapshot() !== false
      const lift = () => config?.treeLiftAncestors?.getSnapshot() !== false
      const subscribe = fn => {
        listeners.add(fn)
        const stops = [config?.workspaceRecencySort?.subscribe(fn), config?.treeLiftAncestors?.subscribe(fn)]
        return () => { listeners.delete(fn); for (const stop of stops) stop?.() }
      }
      function Sidebar(props) {
        if (!props.useWorkspaces || !props.useSessions || !props.useStore)
          return react.createElement(Browser, props)
        return react.createElement(OrderedSidebar, props)
      }
      function OrderedSidebar(props) {
        const sort = react.useSyncExternalStore(subscribe, enabled)
        const tree = react.useSyncExternalStore(subscribe, lift)
        const order = props.useStore(s => s.orderBy)
        const group = props.useStore(s => s.groupBy)
        const filter = props.useStore(s => s.archivedFilter ?? 'default')
        const summaries = props.useSessions(s => s.byId)
        const state = props.useWorkspaces(s => s)
        const items = react.useMemo(() => {
          if (!sort || order !== 'updated' || group === 'flat' || !summaries) return state.items
          try {
            return orderGroups(state.items, summaries, state.archivedSessionIds, filter, tree && group === 'workspace-tree')
          } catch (error) {
            console.warn('Workspace extensions: using original order', error)
            return state.items
          }
        }, [sort, order, group, summaries, state.items, state.archivedSessionIds, filter, tree])
        const view = react.useMemo(() => ({ ...state, items }), [state, items])
        return react.createElement(Browser, { ...props, useWorkspaces: select => select(view) })
      }
      entry.component = Sidebar
      undo = () => {
        if (entry.component === Sidebar) entry.component = Browser
        active = false
        for (const fn of listeners) fn()
      }
    }
    refresh()
    const stop = slots.subscribe(key, refresh)
    return () => { stop(); undo() }
  }, 'workspace-extensions: sidebar ordering')
}

// Defines the "Workspace extensions" page shown in DSH Settings.
// Uses only the bundle's existing `react` and `_deepseek_ai_dsh_client_store`
// bindings; no extra imports.
const EXT_NS = 'workspace.extensions'
const extLocale = {
  zh: {
    nav: '工作区扩展',
    title: '工作区扩展',
    intro: '控制侧栏工作区列表与界面缩放的扩展行为。修改立即生效并保存到当前 profile。',
    sortTitle: '「最近更新」时按会话时间排序工作区',
    sortDesc: '开启后，在「最近更新」模式下，工作区按各自最新可见会话的更新时间降序排列；关闭则保持内置行为（工作区分组固定为手动拖拽顺序，仅组内会话按时间排序）。',
    treeTitle: '工作区树中由活跃子工作区带动祖先上移',
    treeDesc: '开启后，在「按工作区树」模式下，子工作区有新动态时会把祖先一起带到前面；关闭则每个工作区只按自己的会话时间排名。',
    widthTitle: '对话区全宽显示',
    widthDesc: '消息和输入框随右侧可用宽度自动调整。关闭后恢复原来的宽度，可手动拖动边缘调整。',
    zoomTitle: '放大缩小控制整个界面',
    zoomDesc: '开启后，Ctrl/⌘ + 加号、减号缩放整个 DSH 界面（侧栏、对话区、面板与弹窗），Ctrl/⌘ + 0 重置为 100%；关闭则恢复内置行为：只调整对话等区域的字号。',
    zoomLevelTitle: '界面缩放级别',
    zoomLevelDesc: '当前 {percent}%。每次按快捷键或点按钮调整 10%。',
    zoomOut: '缩小',
    zoomIn: '放大',
    zoomReset: '重置为 100%',
    loading: '正在读取配置…',
    unavailable: '当前 profile 未提供该插件的设置。',
    saveFailed: '保存失败，已恢复为宿主当前值。',
    readonly: '当前配置只读。',
  },
  en: {
    nav: 'Workspace extensions',
    title: 'Workspace extensions',
    intro: 'Controls the sidebar workspace list and interface zoom extensions. Changes apply immediately and are saved to the current profile.',
    sortTitle: 'Sort workspace groups by session time under Last updated',
    sortDesc: 'When on, Last updated orders workspace groups by their newest visible session update. Off restores the bundled behavior: groups keep the Host order and only sessions inside a group follow recency.',
    treeTitle: 'Let an active descendant lift its ancestors in the workspace tree',
    treeDesc: 'When on, a Workspace tree takes the newest time in its registered subtree, so an active child carries its ancestors up. Off ranks each Workspace only by its own sessions.',
    widthTitle: 'Full-width conversation',
    widthDesc: 'Fit messages and the composer to the available pane. Turn off to restore the previous width and drag handles.',
    zoomTitle: 'Zoom controls the whole interface',
    zoomDesc: 'When on, primary + plus/minus scales the entire DSH interface (sidebar, conversation, panels, dialogs) and primary + 0 resets to 100%. Off restores the bundled behavior: only font sizes change.',
    zoomLevelTitle: 'Interface zoom level',
    zoomLevelDesc: 'Currently {percent}%. Each shortcut press or button changes it by 10%.',
    zoomOut: 'Zoom out',
    zoomIn: 'Zoom in',
    zoomReset: 'Reset to 100%',
    loading: 'Reading configuration…',
    unavailable: 'This profile does not expose the plugin settings.',
    saveFailed: 'Save failed; the Host value has been restored.',
    readonly: 'Configuration is read-only.',
  },
}

function WorkspaceExtensionsSettings({ useWorkspaceExtensionsSettings, save, t }) {
  const snapshot = useWorkspaceExtensionsSettings((s) => s)
  const [error, setError] = react.useState(null)
  const value = (snapshot && snapshot.value) || {}
  const ready = snapshot && snapshot.status === 'ready'
  const editable = ready && snapshot.writable === true
  const zoomPercent = clampAppZoom(typeof value.appZoomPercent === 'number' ? value.appZoomPercent : 100)
  const commit = (field, next) => {
    setError(null)
    Promise.resolve(save(field, next)).then(
      (ok) => { if (!ok) setError(t('saveFailed')) },
      () => { setError(t('saveFailed')) },
    )
  }
  const toggle = (field) => (event) => { commit(field, event.target.checked) }
  const rowStyle = {
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '16px',
    padding: '14px 0', borderTop: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.22))',
  }
  const textStyle = { display: 'flex', flexDirection: 'column', gap: '4px', minWidth: 0 }
  const titleStyle = { fontSize: '14px', fontWeight: 500, color: 'var(--dsw-alias-label-primary)', lineHeight: '20px' }
  const descStyle = { fontSize: '12px', color: 'var(--dsw-alias-label-secondary)', lineHeight: '18px' }
  const checkboxStyle = {
    width: '16px', height: '16px', marginTop: '2px', flex: 'none',
    accentColor: 'var(--dsw-alias-label-primary)', cursor: editable ? 'pointer' : 'default',
  }
  const buttonStyle = {
    minWidth: '32px', height: '28px', padding: '0 10px', borderRadius: '6px',
    border: '1px solid var(--dsw-alias-border-l2, rgba(127,127,127,.3))', background: 'transparent',
    color: 'var(--dsw-alias-label-primary)', fontSize: '13px', lineHeight: '26px',
    cursor: editable ? 'pointer' : 'default', opacity: editable ? 1 : 0.5,
  }
  const row = (field, title, desc) => react.createElement('label', { style: rowStyle, key: field },
    react.createElement('span', { style: textStyle },
      react.createElement('span', { style: titleStyle }, title),
      react.createElement('span', { style: descStyle }, desc)),
    react.createElement('input', {
      type: 'checkbox', role: 'switch', 'aria-checked': value[field] !== false,
      checked: value[field] !== false, disabled: !editable, style: checkboxStyle,
      onChange: toggle(field),
    }))
  const zoomControls = react.createElement('span', {
    style: { display: 'flex', alignItems: 'center', gap: '6px', flex: 'none' },
  },
  react.createElement('button', {
    type: 'button', style: buttonStyle, disabled: !editable, 'aria-label': t('zoomOut'), title: t('zoomOut'),
    onClick: () => { commit('appZoomPercent', clampAppZoom(zoomPercent - APP_ZOOM_STEP)) },
  }, '−'),
  react.createElement('button', {
    type: 'button', style: Object.assign({}, buttonStyle, { minWidth: '58px' }), disabled: !editable,
    'aria-label': t('zoomReset'), title: t('zoomReset'),
    onClick: () => { commit('appZoomPercent', APP_ZOOM_DEFAULT) },
  }, zoomPercent + '%'),
  react.createElement('button', {
    type: 'button', style: buttonStyle, disabled: !editable, 'aria-label': t('zoomIn'), title: t('zoomIn'),
    onClick: () => { commit('appZoomPercent', clampAppZoom(zoomPercent + APP_ZOOM_STEP)) },
  }, '+'))
  const zoomRow = react.createElement('div', { style: rowStyle, key: 'appZoomPercent' },
    react.createElement('span', { style: textStyle },
      react.createElement('span', { style: titleStyle }, t('zoomLevelTitle')),
      react.createElement('span', { style: descStyle }, t('zoomLevelDesc', { percent: zoomPercent }))),
    zoomControls)
  return react.createElement('div', {
    style: { display: 'flex', flexDirection: 'column', padding: '4px 0', color: 'var(--dsw-alias-label-primary)' },
  },
  react.createElement('div', { style: { fontSize: '16px', fontWeight: 600, lineHeight: '24px' } }, t('title')),
  react.createElement('div', { style: Object.assign({}, descStyle, { marginTop: '4px' }) }, t('intro')),
  snapshot && snapshot.status === 'unavailable'
    ? react.createElement('div', { style: Object.assign({}, descStyle, { marginTop: '12px' }) }, t('unavailable'))
    : react.createElement(react.Fragment, null,
      !ready ? react.createElement('div', { style: Object.assign({}, descStyle, { marginTop: '12px' }) }, t('loading')) : null,
      row('workspaceRecencySort', t('sortTitle'), t('sortDesc')),
      row('treeLiftAncestors', t('treeTitle'), t('treeDesc')),
      row('fullWidthConversation', t('widthTitle'), t('widthDesc')),
      row('wholeAppZoom', t('zoomTitle'), t('zoomDesc')),
      zoomRow,
      ready && snapshot.writable !== true
        ? react.createElement('div', { style: Object.assign({}, descStyle, { marginTop: '8px' }) }, t('readonly'))
        : null,
      error ? react.createElement('div', {
        style: { fontSize: '12px', color: 'var(--dsw-alias-state-error-primary)', marginTop: '8px' },
      }, error) : null))
}

// Registers the Settings page. Optional service: the sidebar still works in a
// composition without configForms, only this page stays absent.
function registerWorkspaceExtensionsSettings(ctx) {
  ctx.effect(() => ctx.locale.register(EXT_NS, extLocale), 'workspace-extensions: settings dictionaries')
  ctx.inject(['configForms'], (sub) => {
    const form = sub.configForms.get('workspace-extensions')
    const settingsStore = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)(form.getSnapshot())
    sub.effect(() => form.subscribe(() => { settingsStore.set(form.getSnapshot()) }), 'workspace-extensions: settings form')
    const t = sub.locale.bind(EXT_NS)
    sub.slots.inject('settings.section', () => sub.slots.register({
      name: 'settings.section',
      id: 'workspace-extensions',
      order: 60,
      label: () => t('nav'),
      locale: EXT_NS,
      inject: () => ({
        hooks: { workspaceExtensionsSettings: settingsStore },
        save: (field, value) => form.set(field, value),
      }),
    }, WorkspaceExtensionsSettings))
  })
}

// Use the width DSH already measures for each pane, including split views.
// Leave room for the native 32px chat padding, timeline and scrollbar.
function installFullWidth(ctx, config) {
  if (typeof document === 'undefined') return
  ctx.effect(() => {
    const style = document.createElement('style')
    style.textContent = `
      [data-conversation-content]:not([data-conversation-variant="embedded"]) {
        --dsh-chat-user-width: max(0px, calc(var(--dsh-conversation-column-width) - 80px)) !important;
      }
      [data-conversation-content]:not([data-conversation-variant="embedded"]) > [data-width-handle] {
        display: none !important;
      }
    `
    const preference = config?.fullWidthConversation
    const sync = () => {
      if (preference?.getSnapshot() === false) style.remove()
      else if (!style.isConnected) document.head.appendChild(style)
    }
    sync()
    const stop = preference?.subscribe(sync)
    return () => { stop?.(); style.remove() }
  }, 'workspace-extensions: full width conversation')
}

// >>> whole-app-zoom
//
// Whole-interface zoom. The bundled ui-theme plugin binds primary + plus/minus
// to font-size changes, which only visibly grows the conversation text. When
// `wholeAppZoom` is on, this controller intercepts the same keys in the window
// capture phase (before ui-theme's bubble-phase shortcut listener) and scales
// the whole document with CSS zoom instead. Turning the switch off restores the
// bundled font-size behavior untouched.
const APP_ZOOM_MIN = 50
const APP_ZOOM_MAX = 200
const APP_ZOOM_STEP = 10
const APP_ZOOM_DEFAULT = 100

function clampAppZoom(value) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return APP_ZOOM_DEFAULT
  return Math.max(APP_ZOOM_MIN, Math.min(APP_ZOOM_MAX, n))
}

function installWholeAppZoom(ctx, config) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  const root = document.documentElement
  const previousZoom = root.style.zoom
  let form
  let disposed = false
  let pending = 0
  let percent = clampAppZoom(config?.appZoomPercent?.getSnapshot() ?? APP_ZOOM_DEFAULT)
  let enabled = config?.wholeAppZoom?.getSnapshot() !== false

  const hostPercent = () => clampAppZoom(config?.appZoomPercent?.getSnapshot() ?? APP_ZOOM_DEFAULT)
  const apply = () => {
    if (disposed) return
    root.style.zoom = enabled && percent !== APP_ZOOM_DEFAULT ? String(percent / 100) : ''
  }
  apply()

  // Persist through the shared settings form when the service is composed.
  // The form is optional: without configForms the zoom still works for this
  // page session and simply does not survive a reload.
  ctx.inject(['configForms'], (sub) => {
    const own = sub.configForms.get('workspace-extensions')
    form = own
    sub.effect(() => () => { if (form === own) form = undefined }, 'workspace-extensions: app zoom form')
  })

  const settle = (ok) => {
    pending = Math.max(0, pending - 1)
    if (disposed) return
    if (!ok && pending === 0) {
      percent = hostPercent()
      apply()
    }
  }

  const commit = (next) => {
    const value = clampAppZoom(next)
    if (value === percent) return
    percent = value
    apply()
    const target = form
    if (target === undefined) return
    pending += 1
    Promise.resolve(target.set('appZoomPercent', value)).then(settle, () => { settle(false) })
  }

  const sync = () => {
    enabled = config?.wholeAppZoom?.getSnapshot() !== false
    if (pending === 0) {
      const next = hostPercent()
      if (next !== percent) percent = next
    }
    apply()
  }

  ctx.effect(() => {
    const stops = [
      config?.wholeAppZoom?.subscribe(sync),
      config?.appZoomPercent?.subscribe(sync),
    ].filter(Boolean)
    return () => { for (const stop of stops) stop() }
  }, 'workspace-extensions: app zoom config')

  const platform = (typeof navigator !== 'undefined' && (navigator.platform || navigator.userAgent)) || ''
  const isMac = /Mac|iPhone|iPad/.test(platform)

  // Capture phase on window runs before the bubble-phase shortcut dispatcher.
  const onKeyDown = (event) => {
    if (!enabled || event.defaultPrevented || event.isComposing || event.keyCode === 229) return
    if (event.altKey) return
    if (typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')) return
    const primary = isMac ? (event.metaKey || event.ctrlKey) : event.ctrlKey
    if (!primary) return
    let next
    if (event.code === 'Equal' || event.code === 'NumpadAdd') next = percent + APP_ZOOM_STEP
    else if (event.code === 'Minus' || event.code === 'NumpadSubtract') next = percent - APP_ZOOM_STEP
    else if (event.code === 'Digit0' || event.code === 'Numpad0') next = APP_ZOOM_DEFAULT
    else return
    // Shift is part of the plus gesture (primary + shift + Equal); it is not
    // allowed on the other zoom keys.
    if (event.shiftKey && event.code !== 'Equal') return
    if (typeof Element !== 'undefined' && event.target instanceof Element && event.target.closest('.xterm')) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (event.repeat) return
    commit(next)
  }

  ctx.effect(() => {
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, 'workspace-extensions: app zoom shortcuts')

  ctx.effect(() => () => {
    disposed = true
    root.style.zoom = previousZoom
  }, 'workspace-extensions: app zoom restore')
}
// <<< whole-app-zoom

function apply(ctx, config) {
  installSidebar(ctx, config)
  registerWorkspaceExtensionsSettings(ctx)
  installFullWidth(ctx, config)
  installWholeAppZoom(ctx, config)
}
return { inject: ['slots', 'locale', 'uiWorkspace'], apply }
}})
