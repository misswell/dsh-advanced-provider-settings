// Verifies the configurable plugin: Host Config schema defaults/validation and
// the client bundle's flag plumbing and gating expressions.
// usage: node config-gating.test.mjs <plugin dir>
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const dir = path.resolve(process.argv[2] ?? path.join(import.meta.dirname, '..'))

// 1. Host Config schema.
const host = await import(pathToFileURL(path.join(dir, 'lib', 'index.js')).href)
assert.ok(host.Config, 'host exports Config')
assert.deepEqual(Object.keys(host.Config.dict), [
  'recentViewLimit', 'workspaceRecencySort', 'treeLiftAncestors', 'fullWidthConversation', 'wholeAppZoom', 'appZoomPercent',
])
const defaults = host.Config({})
assert.equal(defaults.recentViewLimit.get(), 10)
assert.equal(defaults.workspaceRecencySort.get(), true)
assert.equal(defaults.treeLiftAncestors.get(), true)
assert.equal(defaults.wholeAppZoom.get(), true)
assert.equal(defaults.appZoomPercent.get(), 100)
assert.equal(defaults.fullWidthConversation.get(), true)
assert.equal(host.Config({fullWidthConversation:false}).fullWidthConversation.get(), false)
const off = host.Config({ workspaceRecencySort: false, treeLiftAncestors: false, wholeAppZoom: false, appZoomPercent: 150 })
assert.equal(off.workspaceRecencySort.get(), false)
assert.equal(off.treeLiftAncestors.get(), false)
assert.equal(off.wholeAppZoom.get(), false)
assert.equal(off.appZoomPercent.get(), 150)
assert.throws(() => host.Config({ workspaceRecencySort: 'nope' }), /expected boolean/)
assert.throws(() => host.Config({ treeLiftAncestors: 1 }), /expected boolean/)
assert.throws(() => host.Config({ wholeAppZoom: 'nope' }), /expected boolean/)
assert.throws(() => host.Config({ appZoomPercent: 20 }), /expected|min|greater|range/i)
assert.throws(() => host.Config({ appZoomPercent: 500 }), /expected|max|less|range/i)

const client = fs.readFileSync(path.join(dir, 'lib', 'client.js'), 'utf8')
// 2b. Settings page: registered into settings.section over the workspace-extensions namespace.
assert.ok(client.includes('registerWorkspaceExtensionsSettings(ctx)'), 'settings registration runs inside apply')
assert.ok(client.includes('installWholeAppZoom(ctx, config)'), 'whole-app zoom controller runs inside apply')
assert.ok(client.includes("ctx.inject(['configForms'], (sub) => {"), 'configForms is an optional injected service')
assert.ok(client.includes("sub.configForms.get('workspace-extensions')"), 'reads the workspace-extensions settings namespace')
assert.ok(client.includes("name: 'settings.section'"), 'registers into the settings.section slot')
assert.ok(client.includes("id: 'workspace-extensions'"), 'settings section id')
assert.ok(client.includes('form.set(field, value)'), 'toggles write through the shared config form')
assert.ok(client.includes('workspaceExtensionsSettings: settingsStore'), 'settings snapshot reaches the component as a hook')
assert.ok(client.includes("row('workspaceRecencySort'"), 'sort toggle row is present')
assert.ok(client.includes("row('treeLiftAncestors'"), 'tree toggle row is present')
assert.ok(client.includes("row('wholeAppZoom'"), 'whole-app zoom toggle row is present')
assert.ok(client.includes("commit('appZoomPercent'"), 'zoom level controls write appZoomPercent')

// Test the shipped module using an existing official workspace entry.
const patch = fs.readFileSync(path.join(dir, 'cordis.patch.yml'), 'utf8')
assert.doesNotMatch(patch, /id: ui-workspace|disabled:/)
let plugin
const react = {
  createElement: (Component, props) => Component(props),
  useSyncExternalStore: (_, get) => get(),
  useMemo: fn => fn(),
}
new Function('window', client)({ __ModuleLoader__: { load({id, factory}) {
  assert.equal(id, 'dsh-workspace-extensions')
  plugin = factory(name => name === 'react' ? react : {})
} } })
const original = props => props.useWorkspaces(s => s.items.map(w => w.workspaceId))
const entry = { module: '@deepseek-ai/dsh-client-ui-workspace', component: original }
const cleanup = []
let changed
let entries = []
let orderBy = 'updated'
let enabled = true
const state = {items: ['a','b'].map(id => ({workspaceId:id, sessionIds:[id]})), archivedSessionIds:[]}
const byId = {a:{updatedAt:1}, b:{updatedAt:2}}
const props = {
  useWorkspaces: fn => fn(state),
  useSessions: fn => fn({byId}),
  useStore: fn => fn({orderBy,groupBy:'workspace'}),
}
plugin.apply({
  slots: {entries: () => entries, subscribe: (_, fn) => { changed = fn; return () => {changed = null} }},
  effect: fn => cleanup.push(fn()), locale: {register: () => () => {}}, inject: () => {},
}, {workspaceRecencySort:{getSnapshot: () => enabled}})
entries = [entry]
changed()
assert.deepEqual(entry.component(props), ['b','a'])
byId.a.updatedAt = 3
assert.deepEqual(entry.component(props), ['a','b'])
byId.b.updatedAt = 4
enabled = false
assert.deepEqual(entry.component(props), ['a','b'])
enabled = true
orderBy = 'manual'
assert.deepEqual(entry.component(props), ['a','b'])
orderBy = 'updated'
assert.deepEqual(entry.component(props), ['b','a'])
assert.deepEqual(original(props), ['a','b'])
for (const stop of cleanup.reverse()) stop()
assert.equal(entry.component, original)
assert.equal(changed, null)
console.log('settings, live sorting and disposal passed')
