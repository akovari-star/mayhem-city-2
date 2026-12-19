// Which element makes the pause menu scroll sideways on a narrow screen?
import { chromium } from 'playwright'
import { browserBinary } from '../browser.mjs'
const width = +(process.argv[2] || 320), tab = +(process.argv[3] || 0)
const browser = await chromium.launch({ executablePath: browserBinary(), headless: true, args: ['--enable-unsafe-webgpu'] })
const page = await browser.newPage({ viewport: { width, height: 640 } })
await page.goto('http://127.0.0.1:5184/')
await page.waitForFunction(() => window.stats?.t > 3 && window.game, null, { timeout: 60000 })
await page.evaluate(tab => window.game.menu.open(tab), tab)
await page.waitForTimeout(500)
console.log(JSON.stringify(await page.evaluate(() => {
  const o = document.querySelector('#overlay')
  const r = o.getBoundingClientRect()
  return { scroll: o.scrollWidth, client: o.clientWidth, wide: [...o.querySelectorAll('*')].filter(e => e.getBoundingClientRect().right > r.right + 0.5 && e.offsetWidth > 0).slice(0, 12).map(e => [e.tagName, e.className || e.id, Math.round(e.getBoundingClientRect().right), e.textContent.slice(0, 30)]) }
})))
await browser.close()
