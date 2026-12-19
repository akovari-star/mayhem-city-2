// Boot the game, report console and page errors, and take screenshots of the
// start and of the market. Usage: node test/smoke.mjs [url]
import { chromium } from 'playwright'
import { browserBinary, shotPath } from './browser.mjs'

const url = process.argv[2] || 'http://127.0.0.1:5184/'
const browser = await chromium.launch({
  executablePath: browserBinary(),
  headless: process.env.HEADED !== '1',
  args: ['--enable-unsafe-webgpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('console', m => {
  if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text())
})
page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)))
await page.addInitScript(() => {
  localStorage.setItem(
    'mayhem-city-2.preferences.v1',
    JSON.stringify({ language: 'hu', sound: false, music: false, adaptive: false, quality: 1 })
  )
})
const started = Date.now()
await page.goto(url)
await page.waitForFunction(() => window.stats?.t > 5 && window.game, null, { timeout: 60000 })
console.log('Booted in', ((Date.now() - started) / 1000).toFixed(1), 's')
await page.waitForTimeout(1500)
await page.screenshot({ path: shotPath('smoke-start'), type: 'jpeg', quality: 80 })
const view = process.env.VIEW || 'market'
if (view === 'market') {
  await page.evaluate(() => {
    const g = window.game
    g.transport({ x: 34, z: 64, y: 3.25, yaw: 0 })
  })
  await page.waitForTimeout(2500)
  await page.screenshot({ path: shotPath('smoke-market'), type: 'jpeg', quality: 80 })
  const info = await page.evaluate(() => {
    const g = window.game
    return {
      pos: g.car.pos.toArray().map(v => +v.toFixed(2)),
      up: +g.car.up.y.toFixed(3),
      active: [...g.props.active].filter(it => it.market).length,
      market: g.city.market.items.length,
      watched: g.ledger.watched.size,
    }
  })
  console.log(JSON.stringify(info))
}
if (view === 'mission') {
  await page.evaluate(() => {
    const g = window.game
    g.startMission()
    const start = g.sim.time
    g.pilot = game => {
      const t = game.sim.time - start
      game.keys = { KeyW: t < 0.5 || (t > 0.85 && t < 1.7), KeyA: t >= 0.5 && t < 0.85, KeyS: t > 2.4 }
    }
  })
  await page.waitForFunction(() => window.game.mission.state === 'chain' && window.game.sim.time - window.game.mission.chainT > 1.6, null, { timeout: 30000 })
  await page.screenshot({ path: shotPath('smoke-mission'), type: 'jpeg', quality: 85 })
  await page.evaluate(() => {
    window.game.pilot = null
    window.game.menu.open(6)
  })
  await page.waitForTimeout(400)
  await page.screenshot({ path: shotPath('smoke-brief'), type: 'jpeg', quality: 85 })
  await page.evaluate(() => window.game.menu.open(0))
  await page.waitForTimeout(400)
  await page.screenshot({ path: shotPath('smoke-pause'), type: 'jpeg', quality: 85 })
}
console.log(errors.length ? errors.slice(0, 30).join('\n') : 'No console errors')
await browser.close()
