import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const pkg = JSON.parse(fs.readFileSync('package.json'))
const sources = ['recency', 'sidebar', 'settings-section', 'full-width', 'whole-app-zoom']
  .map(name => fs.readFileSync('src/client/' + name + '.js', 'utf8')).join('\n')
const client = `window.__ModuleLoader__.load({id: ${JSON.stringify(pkg.name)}, factory: require => {
const react = require('react')
const _deepseek_ai_dsh_client_store = require('@deepseek-ai/dsh-client-store')
${sources}
function apply(ctx, config) {
  installSidebar(ctx, config)
  registerWorkspaceExtensionsSettings(ctx)
  installFullWidth(ctx, config)
  installWholeAppZoom(ctx, config)
}
return { inject: ['slots', 'locale', 'uiWorkspace'], apply }
}})
`
fs.mkdirSync('lib', {recursive:true})
fs.copyFileSync('src/host/index.js', 'lib/index.js')
fs.writeFileSync('lib/client.js', client)
