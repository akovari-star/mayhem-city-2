// The phone checks in the Mac's own WebKit. Needs macOS with the Xcode command
// line tools, and the development server. Compiles its small runner on demand.
import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { webkit } from './page/webkit.mjs'
const url = process.argv[2] || 'http://127.0.0.1:5184/'
// The page gets the module as plain functions.
const checks = readFileSync('test/page/phone.mjs', 'utf8').replace(/^export /gm, '')
const ready = `for (let i = 0; i < 300 && !(window.stats?.t > 9 || window.game?.paused); i++) await new Promise(r => setTimeout(r, 100));
if (!window.game) return JSON.stringify([[false, 'the game started', document.querySelector('#boot span')?.textContent]]);
`
const engine = `const b = game.stage.renderer.backend, gl = b.isWebGPUBackend;
return JSON.stringify([[true, 'the game runs', (gl ? 'WebGPU' : 'WebGL 2') + ', ' + navigator.userAgent]])`
const run = (name, options, calls) =>
  webkit(name, url, {
    setup: checks + '\nwindow.fixedWeather = "dry"\nemulate(' + JSON.stringify(options) + ')',
    scripts: [ready + engine, ...calls.map(c => checks + `\nreturn JSON.stringify(await ${c}(game))`)],
    flags: ['--shot', resolve('test-results/webkit-' + name + '.png')],
  })
mkdirSync('test-results', { recursive: true })
let failed = 0
for (const { name, code, out } of await Promise.all([
  run('pointers', {}, ['pointers']),
  run('tilting', {}, ['tilting']),
  run('cornering', { known: true, saved: { steering: 'tilt' } }, ['cornering']),
  run('restored', { saved: { steering: 'tilt' } }, ['restored']),
])) {
  console.log('— ' + name)
  if (code) failed++
  for (const line of out.trim().split('\n')) {
    if (!line.startsWith('[[')) {
      console.log('     ' + line)
      continue
    }
    for (const [ok, title, detail] of JSON.parse(line)) {
      if (!ok) failed++
      console.log((ok ? 'ok   ' : 'FAIL ') + title + (detail ? ' — ' + detail : ''))
    }
  }
}
console.log(failed ? failed + ' problems' : 'All phone checks passed in WebKit')
process.exitCode = failed ? 1 : 0
