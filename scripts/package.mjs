import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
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
// The online page shows the title at once and fills the bar while it downloads.
// The files are then taken from the browser's cache, not downloaded again.
const [code] = html.match(/<script type="module"[^>]+src="[^"]+"><\/script>/)
const [styles] = html.match(/<link rel="stylesheet"[^>]+>/)
const urls = [styles, code].map(tag => tag.match(/(?:src|href)="([^"]+)"/)[1])
const size = urls.reduce((sum, url) => sum + statSync(resolve('dist', url)).size, 0)
const loader = `<script>
      ;(async () => {
        const bar = document.querySelector('#boot i')
        const [styles, code] = ${JSON.stringify(urls)}
        let bytes = 0
        const download = async url => {
          const reader = (await fetch(url)).body.getReader()
          for (;;) {
            const { done, value } = await reader.read()
            if (done) return
            bytes += value.length
            const percent = Math.min(30, Math.round((30 * bytes) / ${size}))
            bar.style.setProperty('--done', percent / 100)
            bar.setAttribute('aria-valuenow', percent)
          }
        }
        await Promise.all([styles, code].map(download)).catch(() => {})
        const link = document.createElement('link')
        link.rel = 'stylesheet'
        link.onload = link.onerror = () => import(code)
        link.href = styles
        document.head.append(link)
      })()
    </script>`
const online = html
  .replace(code, '')
  .replace(styles, '')
  .replace('</body>', () => loader + '\n  </body>')
writeFileSync('dist/index.html', online)
const hash = createHash('sha1').update(online)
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
