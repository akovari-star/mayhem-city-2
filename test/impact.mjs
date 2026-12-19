import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('http://127.0.0.1:5183/')
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  await page.evaluate(() => {
    const g = game,
      t = g.traffic
    for (const a of t.all) t.deactivate(a)
    const estate = t.vehicles.find(a => a.type === 'estate')
    const edge = t.vehicles.find(o => o.edge.d === 0 && o.edge.road === 0 && o.edge.to.z === 0).edge
    // Isolate an offset rear-end collision using both full rigid bodies.
    t.all = []
    t.patrols = []
    t.vehicles = [estate]
    Object.assign(estate, {
      edge,
      dir: 0,
      turn: null,
      plan: null,
      outer: false,
      road: 0,
      vert: true,
      offset: 2.17,
      x: 2.17,
      z: 24,
      y: 0,
      yaw: 0,
      speed: 0,
      desired: 0,
    })
    estate.q.identity()
    g.transport({ x: 3, z: 34 })
    g.car.hasDriven = true
    g.car.body.setLinvel({ x: 0, y: 0, z: -34 }, true)
    g.stage.orbit = 2.2
    g.stage.orbitTimer = 10
    g.stage.pitch = 0.062
    g.settings.shake = false
    g.settings.flashing = false
  })
  await page.waitForFunction(() => game.car.damage > 0)
  await page.waitForTimeout(540)
  await page.screenshot({ path: shotPath('impact'), quality: 95 })
  const result = await page.evaluate(() => {
    const g = game,
      t = g.traffic,
      vehicle = t.vehicles[0],
      root = t.render.wrecks.get(vehicle)
    const displacement = parts =>
      parts.reduce((max, part) => {
        const a = part.geometry.attributes.position.array
        for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - part.userData.original[i]))
        return max
      }, 0)
    const stats = {
      player: displacement(g.model.objects),
      npc: displacement(root.children),
      damage: g.car.damage,
      loose: g.fx.items.some(a => a.mesh),
      missing: !g.model.panels.front.visible,
      tier: g.tier,
    }
    const at = g.car.pos.clone()
    t.render.draw([], at, g.sim.time)
    stats.freed = !t.render.wrecks.has(vehicle)
    t.draw(g.car)
    stats.replayed = displacement(t.render.wrecks.get(vehicle).children)
    g.repair()
    stats.repaired = displacement(g.model.objects) === 0 && g.model.panels.front.visible && g.car.damage === 0
    return stats
  })
  console.log(result)
  assert.ok(result.player > 0.25 && result.npc > 0.25 && result.damage > 15 && result.loose && result.missing)
  assert.ok(result.repaired && result.freed && result.replayed === result.npc)
  assert.equal(result.tier, 1)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
