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
