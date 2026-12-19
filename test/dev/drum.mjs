// Where does the cable drum go? Prints its path after a scripted hit.
import { chromium } from 'playwright'
import { browserBinary } from '../browser.mjs'
const route = JSON.parse(process.argv[2] || '[[0.45,"W"],[0.5,"WD"],[6,"W"]]')
const browser = await chromium.launch({ executablePath: browserBinary(), headless: true, args: ['--enable-unsafe-webgpu','--disable-background-timer-throttling','--disable-renderer-backgrounding'] })
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
page.on('pageerror', e => console.log('pageerror', e.message))
await page.addInitScript(() => localStorage.setItem('mayhem-city-2.preferences.v1', JSON.stringify({ language: 'en', sound: false, adaptive: false, quality: 0 })))
await page.goto('http://127.0.0.1:5184/')
await page.waitForFunction(() => window.stats?.t > 5 && window.game, null, { timeout: 60000 })
await page.evaluate(route => {
  const g = window.game
  g.startMission()
  const start = g.sim.time
  const drum = g.city.market.items.find(it => it.type === 'drum')
  window.__path = []
  window.__hits = []
  const orig = g.props.hit.bind(g.props)
  g.props.hit = (it, o, j, pt) => { if (it.market && o && o !== g.car) window.__hits.push([+(g.sim.time - start).toFixed(2), it.type, it.index, o.kind, o.type, +j.toFixed(1), !!o.broken, !!o.moving, it.broken]); orig(it, o, j, pt) }
  let next = 0
  g.pilot = game => {
    const t = game.sim.time - start
    let acc = 0, keys = ''
    for (const [d, k] of route) { if (t < acc + d) { keys = k; break } acc += d }
    game.keys = { KeyW: keys.includes('W'), KeyA: keys.includes('A'), KeyD: keys.includes('D'), KeyS: keys.includes('S') }
    if (t > next) {
      next += 0.25
      const b = drum.body
      const p = b ? b.translation() : null, v = b ? b.linvel() : null
      window.__path.push([+t.toFixed(2), +game.car.pos.x.toFixed(1), +game.car.pos.z.toFixed(1), p ? +p.x.toFixed(1) : null, p ? +p.y.toFixed(2) : null, p ? +p.z.toFixed(1) : null, v ? +Math.hypot(v.x, v.z).toFixed(1) : null, b ? b.isSleeping() : null])
    }
  }
}, route)
await page.waitForFunction(() => window.game.mission.state === 'done' || window.__path.length > 40, null, { timeout: 60000 })
console.log((await page.evaluate(() => window.__path)).map(r => r.join(' ')).join('\n'))
console.log((await page.evaluate(() => window.__hits)).map(r => r.join(' ')).join('\n'))
await browser.close()
