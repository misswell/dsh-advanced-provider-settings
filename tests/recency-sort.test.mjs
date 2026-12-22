// Verifies the Workspace recency ordering that ships in the patched client
// bundle. The functions under test are extracted from patched/client.js, so
// this exercises the exact code appended to the installed bundle.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const bundlePath = process.argv[2] ?? path.join(here, '..', 'lib', 'client.js')
const src = fs.readFileSync(bundlePath, 'utf8')

function slice(startNeedle, endNeedle) {
  const a = src.indexOf(startNeedle)
  const b = src.indexOf(endNeedle, a + startNeedle.length)
  if (a === -1 || b === -1) throw new Error(`cannot extract ${startNeedle}`)
  return src.slice(a, b)
}

const code = [
  'const assertNever$1 = value => { throw new Error("unexpected " + value) }',
  slice('function sessionVisible(session,current,archived,archivedFilter){', 'function sectionMembers('),
  slice('function folderPath(path){', 'function owningParentFolder('),
  slice('function owningParentFolder(path,parents){', 'function workspaceRecency('),
  slice('function workspaceRecency(workspace,summaries,archived,archivedFilter){', 'const FLAT_SESSION_ORDER_KEY='),
  'return { orderWorkspacesByRecency, orderWorkspaceTreeByRecency, workspaceRecency }',
].join('\n')
const { orderWorkspacesByRecency, orderWorkspaceTreeByRecency } = new Function(code)()

const session = (id, updatedAt, extra = {}) => ({
  id, updatedAt, blank: false, origin: 'user', ...extra,
})
const ws = (workspaceId, sessionIds, workspacePath = `/w/${workspaceId}`) => ({
  workspaceId, path: workspacePath, title: workspaceId, createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z', sessionIds,
})
const ids = list => list.map(w => w.workspaceId)

// 1. Screenshot scenario: TinyTodo's Session was just updated; the Workspace
//    registry order is unchanged, yet TinyTodo must lead the sidebar.
{
  const workspaces = [ws('sync', ['s1']), ws('Bruno', ['b1']), ws('PhotoCraft', ['p1']), ws('TinyTodo', ['t1']), ws('thinkrail', ['r1'])]
  const summaries = {
    s1: session('s1', 500), b1: session('b1', 400), p1: session('p1', 300),
    t1: session('t1', 1000), r1: session('r1', 200),
  }
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, [], 'default')),
    ['TinyTodo', 'sync', 'Bruno', 'PhotoCraft', 'thinkrail'])
  assert.deepEqual(ids(workspaces), ['sync', 'Bruno', 'PhotoCraft', 'TinyTodo', 'thinkrail'], 'input order stays untouched')

  // 2. Next conversation in PhotoCraft moves PhotoCraft to the front.
  summaries.p1 = session('p1', 2000)
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, [], 'default')),
    ['PhotoCraft', 'TinyTodo', 'sync', 'Bruno', 'thinkrail'])
}

// 3. Equal ranks (including Workspaces without visible Sessions) keep Host order.
{
  const workspaces = [ws('a', ['a1']), ws('empty', []), ws('b', ['b1']), ws('c', ['c1'])]
  const summaries = { a1: session('a1', 100), b1: session('b1', 100), c1: session('c1', 50) }
  // Ranked ties keep Host order; Workspaces without visible Sessions rank last.
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, [], 'default')),
    ['a', 'b', 'c', 'empty'])
}

// 4. Blank placeholders, subagent/side Sessions and missing summaries do not rank.
{
  const workspaces = [ws('old', ['o1']), ws('busy', ['blank', 'sub', 'side', 'missing'])]
  const summaries = {
    o1: session('o1', 100),
    blank: session('blank', 9999, { blank: true }),
    sub: session('sub', 9999, { origin: 'subagent' }),
    side: session('side', 9999, { origin: 'side' }),
  }
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, [], 'default')), ['old', 'busy'])
}

// 5. Archived Sessions rank only when the archived filter shows them.
{
  const workspaces = [ws('live', ['l1']), ws('archived', ['a1'])]
  const summaries = { l1: session('l1', 100), a1: session('a1', 500) }
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, ['a1'], 'default')), ['live', 'archived'])
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, ['a1'], 'show')), ['archived', 'live'])
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, ['a1'], 'only')), ['archived', 'live'])
}

// 6. Hierarchy view: an active descendant lifts its ancestors, siblings follow
//    subtree rank, and equal ranks keep Host order.
{
  const workspaces = [
    ws('c', ['c1'], '/proj/c'),
    ws('a', ['a1'], '/proj/a'),
    ws('b', ['b1'], '/proj/a/b'),
    ws('bchild', ['bc1'], '/proj/a/b/child'),
    ws('d', ['d1'], '/proj/d'),
  ]
  const summaries = {
    c1: session('c1', 300), a1: session('a1', 100), b1: session('b1', 100),
    bc1: session('bc1', 900), d1: session('d1', 300),
  }
  // a/b/child is newest -> its ancestors a and b rise; inside a, b precedes
  // a's own row because a/b's subtree rank (900) beats a's own (100).
  const ordered = ids(orderWorkspaceTreeByRecency(workspaces, summaries, [], 'default'))
  assert.deepEqual(ordered, ['a', 'b', 'bchild', 'c', 'd'])
  // c and d tie at 300; Host order keeps c before d.
}

// 7. Last updated only: rank follows the newest visible Session timestamp,
//    not the number of Sessions, titles, or the Workspace registry timestamp.
{
  const workspaces = [ws('many', ['m1', 'm2', 'm3']), ws('one', ['o1'])]
  const summaries = { m1: session('m1', 10), m2: session('m2', 20), m3: session('m3', 30), o1: session('o1', 31) }
  assert.deepEqual(ids(orderWorkspacesByRecency(workspaces, summaries, [], 'default')), ['one', 'many'])
}

console.log('recency-sort: all assertions passed against ' + bundlePath)
