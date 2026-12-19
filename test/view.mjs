import { launch, shotPath } from './browser.mjs'
let browser = await launch()
try {
  let page = await browser.newPage({
    viewport: { width: +process.env.W || 1440, height: +process.env.H || 900 },
  })
  let errors = 0
  page.on('pageerror', err => {
    errors++
    console.error(err.stack?.slice(0, 1200))
  })
  page.on('console', msg => {
    if (msg.type() !== 'debug' && errors < 10) {
      console.log(msg.type(), msg.text().slice(0, 500))
      if (msg.type() !== 'log') errors++
    }
  })
  await page.goto('http://127.0.0.1:5183/' + (process.env.QUERY || ''))
  await page.waitForFunction(() => window.stats?.t > 5, null, { timeout: 30000 })
  if (process.env.ACTION) await page.evaluate(process.env.ACTION)
  if (process.env.KEY) await page.keyboard.down(process.env.KEY)
  await page.waitForTimeout(+process.env.TIME || 500)
  console.log(await page.evaluate(() => window.stats))
  await page.screenshot({ path: shotPath(process.env.NAME || 'city'), quality: 94 })
} finally {
  await browser.close()
}
