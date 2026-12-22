// Verifies the whole-interface zoom controller extracted from the built bundle.
// It runs the shipped installWholeAppZoom against a fake window/document and
// fake config refs, so keyboard interception, CSS zoom application, config
// sync and persistence fallbacks are exercised without a browser.
// usage: node tests/whole-app-zoom.test.mjs [client.js]
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'

const root = path.resolve(import.meta.dirname, '..')
const bundlePath = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root, 'lib', 'client.js')
const client = fs.readFileSync(bundlePath, 'utf8')
const START = '// >>> whole-app-zoom'
const END = '// <<< whole-app-zoom'
const start = client.indexOf(START)
const end = client.indexOf(END)
assert.ok(start !== -1 && end > start, 'whole-app-zoom block found in the built bundle')
const code = client.slice(start, end + END.length)

const makeRef = (initial) => {
  let value = initial
  const subs = new Set()
  return {
    getSnapshot: () => value,
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn) },
    set(next) { value = next; for (const fn of [...subs]) fn() },
    subscriberCount: () => subs.size,
  }
}

function makeEnv({ platform = 'MacIntel', enabled = true, percent = 100 } = {}) {
  const listeners = new Map()
  const disposers = []
  const rootEl = { style: { zoom: '' } }
  const fakeWindow = {
    addEventListener(type, fn, capture) { listeners.set(type, { fn, capture }) },
    removeEventListener(type, fn) { const l = listeners.get(type); if (l?.fn === fn) listeners.delete(type) },
  }
  const fakeDocument = { documentElement: rootEl }
  const fakeNavigator = { platform }
  const wholeRef = makeRef(enabled)
  const percentRef = makeRef(percent)
  const config = { wholeAppZoom: wholeRef, appZoomPercent: percentRef }
  const saves = []
  const form = {
    setImpl: (field, value) => { saves.push([field, value]); return Promise.resolve(true) },
    set(field, value) { return this.setImpl(field, value) },
  }
  const ctx = {
    inject(deps, cb) {
      assert.deepEqual(deps, ['configForms'])
      cb({
        configForms: { get: (ns) => { assert.equal(ns, 'workspace-extensions'); return form } },
        effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
      })
    },
    effect(fn) { const d = fn(); if (typeof d === 'function') disposers.push(d) },
  }
  const api = new Function('window', 'document', 'navigator',
    `${code}\n; return { installWholeAppZoom, clampAppZoom, APP_ZOOM_STEP, APP_ZOOM_DEFAULT }`)(fakeWindow, fakeDocument, fakeNavigator)
  api.installWholeAppZoom(ctx, config)
  const keydown = (init = {}) => {
    const event = {
      defaultPrevented: false, isComposing: false, keyCode: 0, altKey: false, metaKey: false, ctrlKey: false,
      shiftKey: false, repeat: false, code: 'Equal', target: null,
      preventDefault() { this.defaultPrevented = true },
      stopImmediatePropagation() { this.stopped = true },
      getModifierState() { return false },
      ...init,
    }
    const listener = listeners.get('keydown')
    assert.ok(listener, 'keydown listener is registered')
    assert.equal(listener.capture, true, 'listener uses the capture phase')
    listener.fn(event)
    return event
  }
  return {
    api, rootEl, wholeRef, percentRef, saves, form, keydown,
    dispose() { for (const d of disposers.splice(0).reverse()) d() },
    listenerCount: () => listeners.size,
  }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

// 1. Clamp.
{
  const env = makeEnv()
  const { clampAppZoom } = env.api
  assert.equal(clampAppZoom(10), 50)
  assert.equal(clampAppZoom(999), 200)
  assert.equal(clampAppZoom('abc'), 100)
  assert.equal(clampAppZoom('110'), 110)
  assert.equal(clampAppZoom(109.6), 110)
  env.dispose()
}

// 2. macOS: Meta (primary) and Control both drive the zoom; Alt and plain keys do not.
{
  const env = makeEnv()
  assert.equal(env.rootEl.style.zoom, '', '100% leaves the document untouched')
  let e = env.keydown({ code: 'Equal', metaKey: true })
  assert.equal(e.defaultPrevented, true, 'zoom-in is consumed')
  assert.equal(e.stopped, true, 'propagation stops before the bundled bubble-phase shortcut handler')
  assert.equal(env.rootEl.style.zoom, '1.1')
  assert.deepEqual(env.saves.at(-1), ['appZoomPercent', 110])
  env.keydown({ code: 'Equal', metaKey: true, shiftKey: true })
  assert.equal(env.rootEl.style.zoom, '1.2')
  env.keydown({ code: 'Minus', metaKey: true })
  assert.equal(env.rootEl.style.zoom, '1.1')
  env.keydown({ code: 'Minus', ctrlKey: true })
  assert.equal(env.rootEl.style.zoom, '', 'Control also works on macOS; 100% clears the inline zoom')
  env.keydown({ code: 'Minus', ctrlKey: true })
  assert.equal(env.rootEl.style.zoom, '0.9')
  env.keydown({ code: 'Digit0', metaKey: true })
  assert.equal(env.rootEl.style.zoom, '', 'primary+0 resets to 100%')
  assert.deepEqual(env.saves.at(-1), ['appZoomPercent', 100])

  const before = env.rootEl.style.zoom
  e = env.keydown({ code: 'Equal', altKey: true, metaKey: true })
  assert.equal(e.defaultPrevented, false, 'Alt combinations pass through')
  e = env.keydown({ code: 'Equal' })
  assert.equal(e.defaultPrevented, false, 'unmodified keys pass through')
  e = env.keydown({ code: 'KeyA', metaKey: true })
  assert.equal(e.defaultPrevented, false, 'other primary shortcuts pass through')
  assert.equal(env.rootEl.style.zoom, before)
  env.dispose()
}

// 3. Windows/Linux: Control is primary, Meta alone does nothing.
{
  const env = makeEnv({ platform: 'Win32' })
  let e = env.keydown({ code: 'Equal', metaKey: true })
  assert.equal(e.defaultPrevented, false)
  assert.equal(env.rootEl.style.zoom, '')
  env.keydown({ code: 'Equal', ctrlKey: true })
  assert.equal(env.rootEl.style.zoom, '1.1')
  env.keydown({ code: 'NumpadAdd', ctrlKey: true })
  assert.equal(env.rootEl.style.zoom, '1.2')
  env.keydown({ code: 'NumpadSubtract', ctrlKey: true })
  assert.equal(env.rootEl.style.zoom, '1.1')
  env.dispose()
}

// 4. Repeat events are consumed but do not step again.
{
  const env = makeEnv()
  env.keydown({ code: 'Equal', metaKey: true })
  const e = env.keydown({ code: 'Equal', metaKey: true, repeat: true })
  assert.equal(e.defaultPrevented, true)
  assert.equal(env.rootEl.style.zoom, '1.1')
  env.dispose()
}

// 5. Switch off restores the bundled behavior (no interception, zoom cleared) and back on reapplies.
{
  const env = makeEnv({ enabled: false })
  let e = env.keydown({ code: 'Equal', metaKey: true })
  assert.equal(e.defaultPrevented, false, 'disabled switch lets ui-theme handle font sizes')
  assert.equal(env.rootEl.style.zoom, '')
  env.wholeRef.set(true)
  env.keydown({ code: 'Equal', metaKey: true })
  assert.equal(env.rootEl.style.zoom, '1.1')
  env.wholeRef.set(false)
  assert.equal(env.rootEl.style.zoom, '', 'turning the switch off clears the applied zoom')
  e = env.keydown({ code: 'Equal', metaKey: true })
  assert.equal(e.defaultPrevented, false)
  env.wholeRef.set(true)
  assert.equal(env.rootEl.style.zoom, '1.1', 'stored percent returns when re-enabled')
  env.dispose()
  assert.equal(env.rootEl.style.zoom, '', 'dispose restores the previous inline zoom')
  assert.equal(env.listenerCount(), 0, 'keydown listener is removed on dispose')
  assert.equal(env.wholeRef.subscriberCount(), 0, 'config subscriptions are released')
}

// 6. Host value changes (settings buttons, other client) are applied live.
{
  const env = makeEnv()
  env.percentRef.set(150)
  assert.equal(env.rootEl.style.zoom, '1.5')
  env.keydown({ code: 'Minus', metaKey: true })
  assert.equal(env.rootEl.style.zoom, '1.4')
  assert.deepEqual(env.saves.at(-1), ['appZoomPercent', 140])
  env.dispose()
}

// 7. A refused Host write rolls the local zoom back to the Host value.
{
  const env = makeEnv()
  env.form.setImpl = () => Promise.resolve(false)
  env.keydown({ code: 'Equal', metaKey: true })
  assert.equal(env.rootEl.style.zoom, '1.1', 'optimistic local application')
  await flush()
  assert.equal(env.rootEl.style.zoom, '', 'rejected write reverts to the Host percent (100)')
  env.dispose()
}

console.log('whole-app-zoom: all assertions passed against ' + bundlePath)
