#!/usr/bin/env node
// Build dsh-workspace-extensions:
//   lib/index.js  <- src/host/index.js            (Host half: synced Config schema)
//   lib/client.js <- vendor ui-workspace 0.3.0-rc.4 bundle
//                    + recency-sorting fix
//                    + plugin identity, config plumbing, settings page
//
// Every bundle edit is an exact single-occurrence replacement; a missing or
// duplicated anchor aborts the build instead of shipping a half-patched bundle.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
const NAME = pkg.name
const vendorDir = path.join(root, 'vendor', 'dsh-client-ui-workspace-0.3.0-rc.4')
const builtin = JSON.parse(fs.readFileSync(path.join(vendorDir, 'package.json'), 'utf8'))
const original = fs.readFileSync(path.join(vendorDir, 'client.js'), 'utf8')

function replaceOnce(haystack, needle, replacement) {
  const first = haystack.indexOf(needle)
  if (first === -1) throw new Error(`anchor not found: ${needle.slice(0, 90)}`)
  if (haystack.indexOf(needle, first + 1) !== -1) throw new Error(`anchor not unique: ${needle.slice(0, 90)}`)
  return haystack.slice(0, first) + replacement + haystack.slice(first + needle.length)
}

// ── Part 1: recency-sorting fix on the bundled workspace browser ─────────────

// Helpers: rank Workspaces by the newest visible top-level Session update.
const HELPERS = [
  'function workspaceRecency(workspace,summaries,archived,archivedFilter){let rank=-Infinity;for(const id of workspace.sessionIds){const summary=summaries[id];if(summary===void 0||!sessionVisible(summary,void 0,archived,archivedFilter))continue;if(summary.updatedAt>rank)rank=summary.updatedAt}return rank}',
  'function orderWorkspacesByRecency(workspaces,summaries,archivedSessionIds,archivedFilter){const archived=new Set(archivedSessionIds);return workspaces.map((workspace,index)=>({workspace,index,rank:workspaceRecency(workspace,summaries,archived,archivedFilter)})).sort((a,b)=>b.rank===a.rank?a.index-b.index:b.rank-a.rank).map(entry=>entry.workspace)}',
  'function orderWorkspaceTreeByRecency(workspaces,summaries,archivedSessionIds,archivedFilter){const archived=new Set(archivedSessionIds);const idByPath=new Map(workspaces.map(workspace=>[workspace.path,workspace.workspaceId]));const paths=[...idByPath.keys()];const children=new Map;for(const workspace of workspaces){const parentPath=owningParentFolder(workspace.path,paths);const parent=parentPath===void 0?void 0:idByPath.get(parentPath);if(parent!==void 0){const list=children.get(parent);if(list===void 0)children.set(parent,[workspace.workspaceId]);else list.push(workspace.workspaceId)}}const own=new Map(workspaces.map(workspace=>[workspace.workspaceId,workspaceRecency(workspace,summaries,archived,archivedFilter)]));const ranks=new Map;const rankOf=id=>{const cached=ranks.get(id);if(cached!==void 0)return cached;let rank=own.get(id)??-Infinity;for(const child of children.get(id)??[])rank=Math.max(rank,rankOf(child));ranks.set(id,rank);return rank};return workspaces.map((workspace,index)=>({workspace,index,rank:rankOf(workspace.workspaceId)})).sort((a,b)=>b.rank===a.rank?a.index-b.index:b.rank-a.rank).map(entry=>entry.workspace)}',
].join('')

const OLD_ORDERED = 'const orderedWorkspaces=(0,react.useMemo)(()=>workspaces.map(workspace=>{const memberIds=workspace.sessionIds;const baseOrder=orderBy===`updated`?orderByRecency(memberIds,list.byId):reconcileManualOrder(memberIds,sessionOrderByAccount[workspace.workspaceId],list.byId,orderState);return{...workspace,sessionIds:pinCurrentBlank(baseOrder,currentBlank!==void 0&&memberIds.includes(currentBlank)?currentBlank:void 0)}}),[currentBlank,list.byId,orderBy,orderState,sessionOrderByAccount,workspaces]);'
const NEW_ORDERED = 'const orderedWorkspaces=(0,react.useMemo)(()=>{const ordered=workspaces.map(workspace=>{const memberIds=workspace.sessionIds;const baseOrder=orderBy===`updated`?orderByRecency(memberIds,list.byId):reconcileManualOrder(memberIds,sessionOrderByAccount[workspace.workspaceId],list.byId,orderState);return{...workspace,sessionIds:pinCurrentBlank(baseOrder,currentBlank!==void 0&&memberIds.includes(currentBlank)?currentBlank:void 0)}});if(orderBy!==`updated`)return ordered;return groupBy===`workspace-tree`?orderWorkspaceTreeByRecency(ordered,list.byId,archivedSessionIds,archivedFilter):orderWorkspacesByRecency(ordered,list.byId,archivedSessionIds,archivedFilter)},[archivedFilter,archivedSessionIds,currentBlank,groupBy,list.byId,orderBy,orderState,sessionOrderByAccount,workspaces]);'

const OLD_DRAG = 'const siblings=workspaces.filter(workspace=>parents.get(workspace.workspaceId)===owner);const rowIndex=siblings.findIndex(workspace=>workspace.workspaceId===over.id);if(rowIndex===-1)return;const anchor=over.half===`before`?over.id:siblings[rowIndex+1]?.workspaceId;if(anchor===activeDrag.workspaceId)return;'
const NEW_DRAG = 'const siblings=hostWorkspaces.filter(workspace=>parents.get(workspace.workspaceId)===owner);const rowIndex=siblings.findIndex(workspace=>workspace.workspaceId===over.id);if(rowIndex===-1)return;const anchor=over.half===`before`?over.id:siblings[rowIndex+1]?.workspaceId;beginManualWorkspaceOrder();if(anchor===activeDrag.workspaceId)return;'

let client = original
client = replaceOnce(client, 'const FLAT_SESSION_ORDER_KEY=`__flat_session_order__`;', `${HELPERS}const FLAT_SESSION_ORDER_KEY=\`__flat_session_order__\`;`)
client = replaceOnce(client, OLD_ORDERED, NEW_ORDERED)
client = replaceOnce(
  client,
  'function SessionTree({list,useSessionStatus,startSession,open,workspaces,ungroupedSessionIds,',
  'function SessionTree({list,useSessionStatus,startSession,open,workspaces,hostWorkspaces,beginManualWorkspaceOrder,ungroupedSessionIds,',
)
client = replaceOnce(client, OLD_DRAG, NEW_DRAG)
client = replaceOnce(
  client,
  'const pickOrder=(0,react.useCallback)(mode=>{actions.setOrderBy(mode,activeSessionOrders)},[actions,activeSessionOrders]);',
  'const pickOrder=(0,react.useCallback)(mode=>{actions.setOrderBy(mode,activeSessionOrders)},[actions,activeSessionOrders]);const beginManualWorkspaceOrder=(0,react.useCallback)(()=>{if(orderBy===`updated`)actions.setOrderBy(`manual`,activeSessionOrders)},[actions,activeSessionOrders,orderBy]);',
)
client = replaceOnce(
  client,
  'workspaces:orderedWorkspaces,ungroupedSessionIds:orderedUngroupedSessionIds,',
  'workspaces:orderedWorkspaces,hostWorkspaces:workspaces,beginManualWorkspaceOrder,ungroupedSessionIds:orderedUngroupedSessionIds,',
)

// ── Part 2: plugin identity, synced config, settings page ────────────────────

// Own module id (the client loader keys bundles by package name).
client = replaceOnce(client, 'id:`@deepseek-ai/dsh-client-ui-workspace`', `id:\`${NAME}\``)

// recentViewLimit fallback: the Host schema always supplies the ref; this
// keeps the bundle safe if a config arrives without it.
client = replaceOnce(
  client,
  'config.recentViewLimit',
  '(config?.recentViewLimit??{get:()=>10,getSnapshot:()=>10,subscribe:()=>()=>{}})',
)

// Extension options: one observable snapshot store fed by the synced Host
// config. Future features add their own flags here.
client = replaceOnce(
  client,
  'const rowToast=(0,_deepseek_ai_dsh_client_store.createSnapshotStore)(null);',
  'const rowToast=(0,_deepseek_ai_dsh_client_store.createSnapshotStore)(null);'
  + 'const extensionOptions=(0,_deepseek_ai_dsh_client_store.createSnapshotStore)({workspaceRecencySort:true,treeLiftAncestors:true,wholeAppZoom:true,appZoomPercent:100});'
  + 'const syncExtensionOptions=()=>{extensionOptions.set({workspaceRecencySort:config?.workspaceRecencySort?.getSnapshot()!==false,treeLiftAncestors:config?.treeLiftAncestors?.getSnapshot()!==false,wholeAppZoom:config?.wholeAppZoom?.getSnapshot()!==false,appZoomPercent:config?.appZoomPercent?.getSnapshot()??100})};',
)

// Subscribe to the synced config refs; volatile changes apply in place.
client = replaceOnce(
  client,
  'ctx.effect(()=>ctx.locale.register(NS,{zh,en,ja,es,fr,de,ru,pt}),`ui-workspace: dictionaries`);',
  'ctx.effect(()=>ctx.locale.register(NS,{zh,en,ja,es,fr,de,ru,pt}),`ui-workspace: dictionaries`);'
  + 'ctx.effect(()=>{syncExtensionOptions();const stops=[config?.workspaceRecencySort?.subscribe(syncExtensionOptions),config?.treeLiftAncestors?.subscribe(syncExtensionOptions),config?.wholeAppZoom?.subscribe(syncExtensionOptions),config?.appZoomPercent?.subscribe(syncExtensionOptions)].filter(Boolean);return()=>{for(const stop of stops)stop()}},`workspace-extensions: options`);',
)

// Expose the options to the browser component as the `useExtensionOptions` hook.
client = replaceOnce(
  client,
  'shortcuts:ctx.shortcuts.catalog}});const pickerInjected=',
  'shortcuts:ctx.shortcuts.catalog,extensionOptions}});const pickerInjected=',
)
client = replaceOnce(client, 'useWorkspaceShortcuts,requestSearch,', 'useWorkspaceShortcuts,useExtensionOptions,requestSearch,')
client = replaceOnce(
  client,
  'const shortcutState=useWorkspaceShortcuts(state=>state);',
  'const shortcutState=useWorkspaceShortcuts(state=>state);const extensionOptions=useExtensionOptions(options=>options);',
)

// Gate the group sorting by the two feature flags.
client = replaceOnce(
  client,
  'if(orderBy!==`updated`)return ordered;return groupBy===`workspace-tree`?orderWorkspaceTreeByRecency(ordered,list.byId,archivedSessionIds,archivedFilter):orderWorkspacesByRecency(ordered,list.byId,archivedSessionIds,archivedFilter)},[archivedFilter,archivedSessionIds,currentBlank,groupBy,list.byId,orderBy,orderState,sessionOrderByAccount,workspaces]);',
  'if(orderBy!==`updated`||extensionOptions.workspaceRecencySort===false)return ordered;return groupBy===`workspace-tree`&&extensionOptions.treeLiftAncestors!==false?orderWorkspaceTreeByRecency(ordered,list.byId,archivedSessionIds,archivedFilter):orderWorkspacesByRecency(ordered,list.byId,archivedSessionIds,archivedFilter)},[archivedFilter,archivedSessionIds,currentBlank,extensionOptions,groupBy,list.byId,orderBy,orderState,sessionOrderByAccount,workspaces]);',
)

// Renderless marker for live slot inspection: proves which plugin owns the sidebar.
client = replaceOnce(
  client,
  'yield ctx.slots.register({name:`sidebar.workspaces.session.row.action`,id:`pin`,order:200,locale:NS,inject:pinInjected},PinSessionRowButton)',
  'yield ctx.slots.register({name:`sidebar.workspaces.session.row.action`,id:`pin`,order:200,locale:NS,inject:pinInjected},PinSessionRowButton);yield ctx.slots.register({name:`sidebar.workspaces.session.row.action`,id:`workspace-extensions-marker`,order:9999},()=>null)',
)

// Settings page: inject the module-scope component + locale, then register
// the settings.section entry at the end of apply.
const settingsSectionSource = fs.readFileSync(path.join(root, 'src', 'client', 'settings-section.js'), 'utf8')
const wholeAppZoomSource = fs.readFileSync(path.join(root, 'src', 'client', 'whole-app-zoom.js'), 'utf8')
client = replaceOnce(
  client,
  'const NS=`workspace`;const inject=[',
  `${settingsSectionSource}\n${wholeAppZoomSource}\nconst NS=\`workspace\`;const inject=[`,
)
client = replaceOnce(
  client,
  '},WorkspacePickerFactory)}function activeSessionRefusal(',
  '},WorkspacePickerFactory);registerWorkspaceExtensionsSettings(ctx);installWholeAppZoom(ctx,config)}function activeSessionRefusal(',
)

// ── Write artifacts ─────────────────────────────────────────────────────────
fs.mkdirSync(path.join(root, 'lib'), { recursive: true })
fs.copyFileSync(path.join(root, 'src', 'host', 'index.js'), path.join(root, 'lib', 'index.js'))
fs.writeFileSync(path.join(root, 'lib', 'client.js'), client)

if (!client.includes(`id:\`${NAME}\``)) throw new Error('built bundle id does not match package name')
if (pkg.dsh?.client?.inject === undefined) throw new Error('package.json is missing dsh.client.inject')
if (JSON.stringify(pkg.dsh.client.inject) !== JSON.stringify(builtin.dsh.client.inject)) {
  throw new Error('package.json dsh.client.inject drifted from the vendored built-in manifest')
}
if (!pkg.files?.includes('lib')) throw new Error('package.json files is missing lib')
if (!pkg.files?.includes('cordis.patch.yml')) throw new Error('package.json files is missing cordis.patch.yml')
if (builtin.version !== '0.3.0-rc.4') throw new Error(`unexpected vendored base version ${builtin.version}`)

console.log(JSON.stringify({
  name: NAME, version: pkg.version,
  client: { base: builtin.version, bytes: Buffer.byteLength(client) },
  host: { bytes: fs.statSync(path.join(root, 'lib', 'index.js')).size },
}, null, 2))
