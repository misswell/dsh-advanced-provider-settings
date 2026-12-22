// Injected verbatim into the forked ui-workspace client bundle (module scope).
// Defines the "Workspace extensions" page shown in DSH Settings.
// Uses only the bundle's existing `react` and `_deepseek_ai_dsh_client_store`
// bindings; no extra imports.
const EXT_NS = 'workspace.extensions'
const extLocale = {
  zh: {
    nav: '工作区扩展',
    title: '工作区扩展',
    intro: '控制侧栏工作区列表的扩展行为。修改立即生效并保存到当前 profile。',
    sortTitle: '「最近更新」时按会话时间排序工作区',
    sortDesc: '开启后，在「最近更新」模式下，工作区按各自最新可见会话的更新时间降序排列；关闭则保持内置行为（工作区分组固定为手动拖拽顺序，仅组内会话按时间排序）。',
    treeTitle: '工作区树中由活跃子工作区带动祖先上移',
    treeDesc: '开启后，在「按工作区树」模式下，子工作区有新动态时会把祖先一起带到前面；关闭则每个工作区只按自己的会话时间排名。',
    loading: '正在读取配置…',
    unavailable: '当前 profile 未提供该插件的设置。',
    saveFailed: '保存失败，已恢复为宿主当前值。',
    readonly: '当前配置只读。',
  },
  en: {
    nav: 'Workspace extensions',
    title: 'Workspace extensions',
    intro: 'Controls the sidebar workspace list extensions. Changes apply immediately and are saved to the current profile.',
    sortTitle: 'Sort workspace groups by session time under Last updated',
    sortDesc: 'When on, Last updated orders workspace groups by their newest visible session update. Off restores the bundled behavior: groups keep the Host order and only sessions inside a group follow recency.',
    treeTitle: 'Let an active descendant lift its ancestors in the workspace tree',
    treeDesc: 'When on, a Workspace tree takes the newest time in its registered subtree, so an active child carries its ancestors up. Off ranks each Workspace only by its own sessions.',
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
  const toggle = (field) => (event) => {
    const next = event.target.checked
    setError(null)
    Promise.resolve(save(field, next)).then(
      (ok) => { if (!ok) setError(t('saveFailed')) },
      () => { setError(t('saveFailed')) },
    )
  }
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
  const row = (field, title, desc) => react.createElement('label', { style: rowStyle, key: field },
    react.createElement('span', { style: textStyle },
      react.createElement('span', { style: titleStyle }, title),
      react.createElement('span', { style: descStyle }, desc)),
    react.createElement('input', {
      type: 'checkbox', role: 'switch', 'aria-checked': value[field] !== false,
      checked: value[field] !== false, disabled: !editable, style: checkboxStyle,
      onChange: toggle(field),
    }))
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
