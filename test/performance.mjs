import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', e => console.error(e.message.slice(0, 400)))
  page.on('console', m => {
    if (m.type() === 'error') console.error(m.text().slice(0, 320))
  })
  page.setDefaultTimeout(75000)
  await page.goto('http://127.0.0.1:5183/' + (process.env.QUERY || ''))
  await page.waitForFunction(() => window.stats?.t > 5)
  console.log(
    await page.evaluate(() => ({
      mode: window.stats.gpu ? 'WebGPU' : 'WebGL2',
      readySeconds: performance.now() / 1000,
    }))
  )
  for (let setting of ['Daylight', 'Dusk', 'Daylight']) {
    const result = await page.evaluate(async setting => {
      const begin = performance.now()
      if (game.stage.dusk !== (setting === 'Dusk')) game.action('KeyL')
      let start = 0,
        last = 0,
        frames = 0,
        drawMs = []
      for (;;) {
        await new Promise(resolve => requestAnimationFrame(resolve))
        const now = performance.now()
        if (!start) start = now
        if (now - start >= 1200 && last > 0) {
          drawMs.push(now - last)
          frames++
        }
        last = now
        if (now - start >= 4000) break
      }
      drawMs.sort((a, b) => a - b)
      return {
        setting,
        firstFrameMs: Math.round(start - begin),
        fps: Math.round((frames * 1000) / (last - start - 1200)),
        p95: Math.round(drawMs[Math.floor(frames * 0.95)]),
        renderScale: game.stage.scale,
        traffic: window.stats.traffic,
        pedestrians: window.stats.pedestrians,
        bodies: game.sim.world.bodies.len(),
        timeMs: Math.round(last - begin),
      }
    }, setting)
    console.log(result)
    assert.ok(result.fps > 0 && result.traffic > 20)
  }
} finally {
  await browser.close()
}
