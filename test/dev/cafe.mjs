import { chromium } from 'playwright'
import { browserBinary } from '../browser.mjs'
const browser = await chromium.launch({ executablePath: browserBinary(), headless: true, args: ['--enable-unsafe-webgpu'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
await page.goto('http://127.0.0.1:5184/')
await page.waitForFunction(() => window.stats?.t > 3 && window.game, null, { timeout: 60000 })
console.log(JSON.stringify(await page.evaluate(() => {
  const g = game
  const cafes = g.city.blocks.flatMap(b => b.buildings.map(a => ({ a, b }))).filter(o => o.a.shop === 6)
    .sort((p, q) => Math.hypot(p.a.x, p.a.z) - Math.hypot(q.a.x, q.a.z)).slice(0, 3)
  return cafes.map(({ a, b }) => ({ x: Math.round(a.x), z: Math.round(a.z), block: [b.i, b.j, b.x, b.z, !!b.market],
    counters: g.city.props.filter(o => o.type === 'counter' && Math.abs(o.x - a.x) < 12 && Math.abs(o.z - a.z) < 15).length,
    countersAll: b.props.filter(o => o.type === 'counter').map(o => [Math.round(o.x), Math.round(o.z)]) }))
})))
await browser.close()
