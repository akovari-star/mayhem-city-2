import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
const read = file => readFileSync(file, 'utf8')
const moduleText = file => read(resolve('node_modules', file))
let html = read('dist/index.html')
const notices = [
  'Third-party notices for MAYHEM CITY 2',
  'Three.js and Three.js addons\n' + moduleText('three/LICENSE'),
  'Rapier 3D by Dimforge, distributed under Apache License 2.0\n' + read('scripts/Apache-2.0.txt'),
  'Barlow\n' + moduleText('@fontsource/barlow/LICENSE'),
  'Barlow Condensed\n' + moduleText('@fontsource/barlow-condensed/LICENSE'),
  'Anton\n' + moduleText('@fontsource/anton/LICENSE'),
].join('\n\n')
writeFileSync('dist/Third-party notices.txt', notices)
// dist/ is the installable version: list its files for the service worker.
const files = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(
    f => f.isFile() && !['sw.js', 'index.html', 'Third-party notices.txt', '.DS_Store'].includes(f.name)
  )
  .map(f => './' + resolve(f.parentPath, f.name).slice(resolve('dist').length + 1))
  .sort()
const hash = createHash('sha1').update(html)
for (const file of files) hash.update(file).update(readFileSync(resolve('dist', file)))
writeFileSync(
  'dist/sw.js',
  read('scripts/sw.js')
    .replace('__VERSION__', 'mayhem-city-2-' + hash.digest('hex').slice(0, 12))
    .replace('__FILES__', JSON.stringify(['./', ...files]))
)
html = html
  // The single file has no neighbours to install from.
  .replace(/\s*<link rel="manifest"[^>]*>/, '')
  .replace(
    /<link rel="apple-touch-icon"[^>]*>/,
    '<link rel="apple-touch-icon" href="data:image/png;base64,' +
      readFileSync('dist/icon-180.png').toString('base64') +
      '" />'
  )
  .replace(
    /<script type="module"[^>]+src="([^"]+)"><\/script>/,
    (_, path) =>
      '<script type="module">' +
      read(resolve('dist', path)).replace(/<\/script/gi, '<\\/script') +
      '</script>'
  )
  .replace(
    /<link rel="stylesheet"[^>]+href="([^"]+)">/,
    (_, path) => '<style>' + read(resolve('dist', path)) + '</style>'
  )
  .replace(
    '</body>',
    () =>
      '<template id="licences"><pre>' +
      notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
      '</pre></template></body>'
  )
if (/(href|src)="(\.\/)?(assets\/|icon|manifest)/.test(html)) throw Error('Missing inline asset')
writeFileSync('MAYHEM CITY 2.html', html)
console.log('Packaged MAYHEM CITY 2.html, ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB')
