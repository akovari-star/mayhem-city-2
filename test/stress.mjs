import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('http://127.0.0.1:5183/')
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  const result = await page.evaluate(() => {
    const g = game,
      t = g.traffic,
      crowd = g.crowd
    g.paused = true
    // Isolate the crowd and trigger more simultaneous reactions than the
    // joint budget allows. No ambient traffic should affect the count.
    for (let it of t.all) t.deactivate(it)
    t.all = []
    t.cops = []
    t.patrols = t.vehicles = []
    t.wanted = () => {}
    const batch = crowd.people.filter(p => !p.doll && !p.seat && !p.partner).slice(0, 16)
    crowd.people = batch
    crowd.spawn = () => {}
    for (const [i, p] of batch.entries()) {
      Object.assign(p, {
        role: 'phone',
        state: 'pose',
        freeze: 2,
        panic: 0,
        record: 0,
        x: 2.17 + ((i % 4) - 1.5) * 0.54,
        z: 33.7 - Math.floor(i / 4) * 0.58,
        y: 0.11,
        vertical: true,
        dir: 1,
        line: 11.2,
        along: 32,
        mid: 50,
      })
    }
    let contacts = 0,
      peak = 0
    const hits = new Set()
    crowd.onBump = p => {
      contacts++
      hits.add(p)
    }
    // Existing transient debris also expires during the 30-second test.
    const base = g.sim.world.bodies.len() - g.fx.items.filter(a => a.body?.isValid()).length
    g.car.body.setLinvel({ x: 0, y: 0, z: -12 }, true)
    const advance = steps => {
      for (let j = 0; j < steps; j++) {
        g.step()
        if (j % 5 === 0) g.fx.update(0.05, g.car.pos, g.city.near)
        peak = Math.max(peak, crowd.dolls.length)
      }
    }
    advance(15)
    g.car.reset(-2, 24)
    advance(850)
    const recovered = batch.filter(
      p => p.doll == null && p.state !== 'recover' && Number.isFinite(p.x + p.z)
    ).length
    advance(2200)
    return {
      contacts,
      unique: hits.size,
      recovered,
      peak,
      final: crowd.dolls.length,
      items: g.fx.items.length,
      extraBodies: g.sim.world.bodies.len() - base,
    }
  })
  console.log(result)
  assert.equal(result.unique, 16)
  assert.equal(result.contacts, result.unique)
  assert.equal(result.recovered, 16)
  assert.ok(result.peak <= 12 && result.final === 0 && result.items === 0 && result.extraBodies === 0)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
