import { chromium } from 'playwright'
import { browserBinary } from '../browser.mjs'
const browser = await chromium.launch({ executablePath: browserBinary(), headless: true, args: ['--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', e => console.log('pageerror', e.message))
await page.addInitScript(() => localStorage.setItem('mayhem-city-2.preferences.v1', JSON.stringify({ language: 'en', sound: false, adaptive: false, quality: 0 })))
await page.goto('http://127.0.0.1:5184/')
await page.waitForFunction(() => window.stats?.t > 5 && window.game, null, { timeout: 60000 })
await page.evaluate(() => {
  const g = window.game
  g.transport({x:34,z:67,y:3.2,yaw:0})
  window.__log = []
  window.__pos = []
  const orig = g.props.hit.bind(g.props)
  g.props.hit = (it, o, j, pt) => { if (it.market) window.__log.push([+(g.sim.time - window.__start).toFixed(2), it.type, o?.kind, +j.toFixed(1), +g.car.kph.toFixed(0), it.broken]); orig(it, o, j, pt) }
  const start = (window.__start = g.sim.time)
  let next = 0
  g.pilot = game => {
    const t = game.sim.time - start
    game.keys = { KeyW: t < +(new URLSearchParams(location.search).get('w') || 6) }
    if (t > next) { next += 0.25; window.__pos.push([+t.toFixed(2), +game.car.pos.x.toFixed(1), +game.car.pos.y.toFixed(2), +game.car.pos.z.toFixed(1), +game.car.kph.toFixed(0)]) }
  }
})
for (let k = 0; k < 40; k++) {
  const st = await page.evaluate(() => ({ t: window.stats.t, dt: +(window.game.sim.time - window.__start).toFixed(2), paused: window.game.paused, menu: window.game.menu.index, n: window.__log.length }))
  if (k % 4 === 0) console.log(JSON.stringify(st))
  if (st.dt > 7) break
  await page.waitForTimeout(500)
}
const out = await page.evaluate(() => { const g = window.game; const start = window.__start; g.pilot = null; return { log: window.__log, pos: window.__pos, events: g.ledger.events.map(e => [e.kind, e.subject.type, e.trigger?.type, e.billed, +(e.t - start).toFixed(2)]) } })
console.log(JSON.stringify(out.log))
console.log(JSON.stringify(out.pos))
console.log(JSON.stringify(out.events))
await browser.close()
