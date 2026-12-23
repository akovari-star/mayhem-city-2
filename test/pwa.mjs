// The installable build in dist/: manifest, icons and the offline copy. Serves
// the game on this computer, lets the Mac's WebKit store it, stops the server
// and starts the game again without it. Then the stored files are lost, as when
// a phone clears space, and one visit must be enough to work offline again.
// Run `npm run build` first.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { preview } from 'vite'
import { forget, webkit } from './page/webkit.mjs'
const manifest = JSON.parse(readFileSync('dist/manifest.webmanifest', 'utf8'))
for (const { src, sizes } of manifest.icons) {
  const png = readFileSync('dist/' + src)
  assert.equal(png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sizes, src)
}
assert.ok(
  !readFileSync('MAYHEM CITY 2.html', 'utf8').includes('<link rel="manifest"'),
  'single file stays on its own'
)
const port = 5188,
  url = `http://127.0.0.1:${port}/`,
  store = randomUUID()
const serve = () => preview({ logLevel: 'error', preview: { host: '127.0.0.1', port, strictPort: true } })
async function visit(name, last = '') {
  const { code, out } = await webkit('pwa-' + name, url, {
    scripts: [
      `for (let i = 0; i < 300 && !(window.stats?.t > 9); i++) await new Promise(r => setTimeout(r, 100));
await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(r, 9000))]);
await new Promise(r => setTimeout(r, 500));
let files = 0;
for (const name of await caches.keys()) files += (await (await caches.open(name)).keys()).length;
const state = { frames: window.stats?.t, files, controlled: !!navigator.serviceWorker.controller };
${last}
return JSON.stringify(state)`,
    ],
    flags: ['--store', store],
  })
  assert.equal(code, 0, name + ': ' + out)
  const state = JSON.parse(out.split('\n').findLast(line => line.startsWith('{')))
  console.log(name + ' ' + JSON.stringify(state))
  assert.ok(state.frames > 9, 'the game did not start: ' + name)
  return state
}
async function offline(name, last) {
  await assert.rejects(fetch(url), 'the server must be gone')
  assert.ok((await visit(name, last)).controlled)
}
let server = await serve()
try {
  assert.ok((await visit('first-visit')).files >= 8)
  await server.close()
  await offline('offline', 'for (const name of await caches.keys()) await caches.delete(name);')
  server = await serve()
  await visit('files-lost')
  await server.close()
  await offline('offline-again')
} finally {
  forget(store)
}
console.log('Installable build: icons, offline start and recovery of lost files passed')
