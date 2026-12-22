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
  'recentViewLimit', 'workspaceRecencySort', 'treeLiftAncestors', 'wholeAppZoom', 'appZoomPercent',
])
const defaults = host.Config({})
assert.equal(defaults.recentViewLimit.get(), 10)
assert.equal(defaults.workspaceRecencySort.get(), true)
assert.equal(defaults.treeLiftAncestors.get(), true)
assert.equal(defaults.wholeAppZoom.get(), true)
assert.equal(defaults.appZoomPercent.get(), 100)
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

// 2. Client bundle: module id, hooks, gating.
const client = fs.readFileSync(path.join(dir, 'lib', 'client.js'), 'utf8')
assert.ok(client.includes('id:`dsh-workspace-extensions`'), 'bundle id matches package name')
assert.ok(client.includes('shortcuts:ctx.shortcuts.catalog,extensionOptions}});const pickerInjected='), 'extensionOptions injected into browser hooks')
assert.ok(client.includes('useWorkspaceShortcuts,useExtensionOptions,requestSearch,'), 'component receives useExtensionOptions')
assert.ok(client.includes('const extensionOptions=useExtensionOptions(options=>options);'), 'component reads options through the hook')
assert.ok(client.includes('if(orderBy!==`updated`||extensionOptions.workspaceRecencySort===false)return ordered;'), 'master switch gates group sorting')
assert.ok(client.includes('groupBy===`workspace-tree`&&extensionOptions.treeLiftAncestors!==false?orderWorkspaceTreeByRecency('), 'tree lift flag chooses subtree ranking')
assert.ok(client.includes('},[archivedFilter,archivedSessionIds,currentBlank,extensionOptions,groupBy,list.byId,orderBy,orderState,sessionOrderByAccount,workspaces]);'), 'memo recomputes when options change')
assert.ok(client.includes('config?.workspaceRecencySort?.subscribe(syncExtensionOptions)'), 'subscribes to workspaceRecencySort')
assert.ok(client.includes('config?.treeLiftAncestors?.subscribe(syncExtensionOptions)'), 'subscribes to treeLiftAncestors')
assert.ok(client.includes('config?.wholeAppZoom?.subscribe(syncExtensionOptions)'), 'subscribes to wholeAppZoom')
assert.ok(client.includes('config?.appZoomPercent?.subscribe(syncExtensionOptions)'), 'subscribes to appZoomPercent')

// 2b. Settings page: registered into settings.section over the workspace-extensions namespace.
assert.ok(client.includes('registerWorkspaceExtensionsSettings(ctx)'), 'settings registration runs inside apply')
assert.ok(client.includes('installWholeAppZoom(ctx,config)'), 'whole-app zoom controller runs inside apply')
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

// 3. syncExtensionOptions maps synced config refs into the option snapshot.
const m = client.match(/const syncExtensionOptions=\(\)=>\{extensionOptions\.set\(\{[^}]*\}\)\};/)
assert.ok(m, 'syncExtensionOptions found')
const makeRef = value => ({ getSnapshot: () => value })
const runSync = (config) => {
  const store = { value: null, set(v) { this.value = v } }
  new Function('config', 'extensionOptions', `${m[0]}; syncExtensionOptions();`)(config, store)
  return store.value
}
const allTrue = { workspaceRecencySort: true, treeLiftAncestors: true, wholeAppZoom: true, appZoomPercent: 100 }
assert.deepEqual(runSync({
  workspaceRecencySort: makeRef(true), treeLiftAncestors: makeRef(true), wholeAppZoom: makeRef(true), appZoomPercent: makeRef(100),
}), allTrue)
assert.deepEqual(runSync({
  workspaceRecencySort: makeRef(false), treeLiftAncestors: makeRef(true), wholeAppZoom: makeRef(false), appZoomPercent: makeRef(140),
}), { workspaceRecencySort: false, treeLiftAncestors: true, wholeAppZoom: false, appZoomPercent: 140 })
assert.deepEqual(runSync({
  workspaceRecencySort: makeRef(true), treeLiftAncestors: makeRef(false), wholeAppZoom: makeRef(true), appZoomPercent: makeRef(90),
}), { workspaceRecencySort: true, treeLiftAncestors: false, wholeAppZoom: true, appZoomPercent: 90 })
// Missing refs (older host config) fall back to enabled defaults.
assert.deepEqual(runSync({}), allTrue)
assert.deepEqual(runSync(undefined), allTrue)

console.log('config-gating: all assertions passed against ' + dir)
