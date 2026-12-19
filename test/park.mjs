import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  let errors = 0
  page.on('pageerror', e => {
    errors++
    console.error(e.stack?.slice(0, 600))
  })
  page.on('console', m => {
    if (['warning', 'error'].includes(m.type()) && !m.text().includes('deprecated parameters')) {
      errors++
      console.log(m.text().slice(0, 310))
    }
  })
  await page.goto('http://127.0.0.1:5184/')
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  const result = await page.evaluate(() => {
    const g = game
    const lawn = g.city.blocks.find(b => b.park && b.x === 50 && b.z === 250)
    const gap = (x, z) =>
      Math.min(...lawn.props.filter(o => !o.broken).map(o => Math.hypot(o.x - x, o.z - z)))
    const hedge = lawn.props.find(o => o.type === 'bush' && !o.broken && Math.hypot(o.x - 50, o.z - 250) < 29)
    let x = 0,
      z = 0
    for (let i = 8; i < 22; i++)
      for (let j = 8; j < 20; j++) {
        if (gap(50 + i, 250 + j) > 3.5 && gap(50 + i, 255 + j) > 3.5 && gap(50 + i, 260 + j) > 3) {
          x = 50 + i
          z = 250 + j
        }
      }
    if (!x) throw new Error('test needs a clear strip of lawn')
    g.transport({ x: x + 2.35, z: z + 5, y: 0.15 })
    g.stage.mode = 1
    g.city.update(g.car.pos)
    g.props.update(g.car.pos, 0.5)
    g.crowd.populate(g.car)
    g.paused = true
    const walkers = g.crowd.people
      .filter(p => p.state === 'walk' && !p.doll && !p.seat && !p.partner)
      .slice(0, 2)
    const dolls = []
    for (const [i, p] of walkers.entries()) {
      Object.assign(p, { x: i ? x : hedge.x, z: i ? z : hedge.z, y: 0.35 })
      g.crowd.throw(p, { x: 0, z: 0 })
      dolls.push(p.doll)
    }
    for (let j = 0; j < 740; j++) {
      if (j % 5 === 0) g.fx.update(0.05, g.car.pos, g.city.near)
      g.step()
    }
    g.paused = false
    const recovered = walkers.every(p => !p.doll && p.state !== 'recover')
    return {
      hedge: dolls[0].landed,
      grass: dolls[1].landed,
      prints: g.fx.impressions.length,
      recovered,
      x,
      z,
    }
  })
  console.log(result)
  assert.equal(result.hedge, 'hedge')
  assert.equal(result.grass, 'grass')
  assert.ok(result.prints > 0 && result.recovered)
  await page.waitForTimeout(360)
  await page.screenshot({ path: shotPath('imprint'), quality: 92 })
  const expired = await page.evaluate(() => {
    const g = game
    g.paused = true
    for (let j = 0; j < 390; j++) g.fx.update(0.05, g.car.pos, g.city.near)
    return g.fx.impressions.length === 0 && g.fx.pools.impression.mesh.count === 0
  })
  assert.ok(expired)
  assert.equal(errors, 0)
} finally {
  await browser.close()
}
