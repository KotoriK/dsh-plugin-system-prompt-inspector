import { build } from 'esbuild'
import { copyFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'

const root = dirname(fileURLToPath(import.meta.resolve('monaco-editor'))) + '/../..'
await mkdir('lib/monaco', { recursive: true })
const shared = { tsconfigRaw: {}, bundle: true, minify: true, platform: 'browser', target: 'es2022', legalComments: 'inline' }
await build({
  ...shared, format: 'esm', entryPoints: ['src/monaco/runtime.ts'],
  outfile: 'lib/monaco/editor.js', loader: { '.ttf': 'file' }, assetNames: '[name]',
})
await build({
  ...shared, format: 'esm', entryPoints: [root + '/esm/vs/editor/editor.worker.js'],
  outfile: 'lib/monaco/worker.js',
})
for (const file of ['LICENSE', 'ThirdPartyNotices.txt']) await copyFile(root + '/' + file, 'lib/monaco/' + file)
