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
