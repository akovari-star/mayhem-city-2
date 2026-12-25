// Isolates the ways the boot screen can come back. Each experiment counts real
// document loads (sessionStorage survives a reload in the same tab) and checks
// whether the frame loop still advances.
//   node test/reload.mjs            dev-server experiments on a private port
//   PROD=1 node test/reload.mjs     the same page checks against the built file
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, utimesSync, rmSync, mkdirSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { browserBinary, dry } from './browser.mjs'
const port = 5185
const wait = ms => new Promise(r => setTimeout(r, ms))
let server
function startServer() {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', port, '--strictPort'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return new Promise(ok => server.stdout.on('data', d => String(d).includes('ready') && ok()))
}
const prod = process.env.PROD === '1'
if (!prod) await startServer()
const browser = dry(await chromium.launch({ executablePath: browserBinary(), headless: true, args: ['--enable-unsafe-webgpu'] }))
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', e => errors.push(e.message.slice(0, 160)))
page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 160)))
await page.addInitScript(() => {
  sessionStorage.loads = +(sessionStorage.loads || 0) + 1
})
const url = prod ? pathToFileURL(resolve('MAYHEM CITY 2.html')).href + '?bench' : 'http://127.0.0.1:' + port + '/?bench'
await page.goto(url)
await page.waitForFunction(() => window.stats?.t > 5, null, { timeout: 90000 })
const state = () =>
  page.evaluate(() => ({
    loads: +sessionStorage.loads,
    frame: window.stats?.t ?? 0,
    boot: !document.querySelector('#boot')?.classList.contains('done'),
  }))
const results = []
async function experiment(name, act, settle = 3500) {
  const before = await state().catch(() => ({ loads: NaN, frame: NaN }))
  errors.length = 0
  await act()
  await wait(settle)
  try {
    await page.waitForFunction(() => window.stats?.t > 5, null, { timeout: 60000 })
  } catch {
    /* a stopped loop is a result */
  }
  const after = await state().catch(() => ({ loads: NaN, frame: NaN, boot: null }))
  await wait(400)
  const later = await state().catch(() => ({ frame: NaN }))
  const row = {
    experiment: name,
    reloaded: after.loads > before.loads,
    bootVisibleAfter: after.boot,
    loopRunning: later.frame > after.frame,
    errors: [...new Set(errors)].slice(0, 2),
  }
  results.push(row)
  console.log(JSON.stringify(row))
}
const file = 'src/map.js'
if (!prod) {
  const original = readFileSync(file, 'utf8')
  await experiment('touch source file (mtime only)', async () => {
    const now = new Date()
    utimesSync(file, now, now)
  })
  await experiment('rewrite source file with identical bytes', async () => writeFileSync(file, original))
  await experiment('edit source file, then restore it', async () => {
    writeFileSync(file, original + '\n// probe\n')
    await wait(1500)
    writeFileSync(file, original)
  })
  await experiment('write build output MAYHEM CITY 2.html in project root', async () => {
    const out = 'MAYHEM CITY 2.html'
    const existed = existsSync(out)
    const keep = existed ? readFileSync(out) : null
    writeFileSync(out, '<!doctype html><title>probe</title>')
    await wait(1500)
    if (existed) writeFileSync(out, keep)
    else rmSync(out)
  })
  await experiment('write dist/index.html', async () => {
    mkdirSync('dist', { recursive: true })
    writeFileSync('dist/probe.html', '<!doctype html><title>probe</title>')
    await wait(1500)
    rmSync('dist/probe.html')
  })
  await experiment('write a screenshot into test-results', async () => {
    mkdirSync('test-results', { recursive: true })
    writeFileSync('test-results/probe.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xd9]))
  })
  await experiment(
    'dev server stops for 3 s, then starts again',
    async () => {
      server.kill()
      await wait(3000)
      await startServer()
    },
    6000
  )
}
await experiment('in-game arrest and restart', async () => {
  await page.evaluate(() => {
    game.outcome = 'test'
    game.arrest = 4
    game.menu.open(5)
    game.arrest = 0
    game.restart()
    game.menu.close()
  })
})
await experiment('tab hidden and shown (visibilitychange)', async () => {
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true })
    document.dispatchEvent(new Event('visibilitychange'))
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
    game.menu.close()
  })
})
await experiment('exception thrown inside the frame loop', async () => {
  await page.evaluate(() => {
    const original = game.hud.update
    game.hud.update = function () {
      game.hud.update = original
      throw new Error('injected frame error')
    }
  })
})
// The injected exception stops the loop, so start the last check from a fresh page.
await page.reload()
await page.waitForFunction(() => window.stats?.t > 5, null, { timeout: 90000 })
await experiment('graphics device lost', async () => {
  await page.evaluate(() => {
    const backend = game.stage.renderer.backend
    if (backend.isWebGPUBackend) backend.device.destroy()
    else backend.gl.getExtension('WEBGL_lose_context')?.loseContext()
  })
})
console.log('\nSUMMARY')
console.table(results.map(r => ({ ...r, errors: r.errors.join(' | ').slice(0, 90) })))
writeFileSync('test-results/reload-' + (prod ? 'prod' : 'dev') + '.json', JSON.stringify(results, null, 2))
await browser.close()
server?.kill()
