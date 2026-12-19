import { readFileSync, writeFileSync } from 'node:fs'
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
html = html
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
if (/(href|src)="(\.\/)?assets\//.test(html)) throw Error('Missing inline asset')
writeFileSync('MAYHEM CITY 2.html', html)
console.log('Packaged MAYHEM CITY 2.html, ' + (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MiB')
