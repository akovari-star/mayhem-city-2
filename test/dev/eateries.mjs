import { chromium } from 'playwright'
import { browserBinary } from '../browser.mjs'
const browser = await chromium.launch({ executablePath: browserBinary(), headless: true, args: ['--enable-unsafe-webgpu'] })
const page = await browser.newPage({ viewport: { width: 800, height: 450 } })
await page.goto('http://127.0.0.1:5184/')
await page.waitForFunction(() => window.stats?.t > 3 && window.game, null, { timeout: 60000 })
console.log(JSON.stringify(await page.evaluate(() => game.city.blocks.filter(b => !b.market).flatMap(b => b.buildings)
  .filter(b => b.open && (b.shop === 6 || b.shop === 13 || b.shop === 1) && b.az === Math.PI)
  .sort((p, q) => Math.hypot(p.x, p.z) - Math.hypot(q.x, q.z)).slice(0, 5).map(b => [Math.round(b.x), Math.round(b.z), b.shop, Math.round(b.d)]))))
await browser.close()
