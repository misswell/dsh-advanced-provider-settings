// >>> whole-app-zoom
// Injected verbatim into the forked ui-workspace client bundle (module scope).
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
