import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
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
  const snap = async n => page.screenshot({ path: shotPath(n), quality: 95 })
  for (const [id, label] of [
    [6, 'cafe'],
    [4, 'market'],
    [3, 'dealer'],
    [13, 'pizza'],
    [1, 'bar'],
  ]) {
    const pos = await page.evaluate(id => {
      const g = game
      g.restart()
      g.hud.notice = 0.01
      const a = g.city.blocks
        .flatMap(b => b.buildings)
        .filter(b => b.shop === id)
        .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]
      const { x, z, az } = a
      g.transport({ x: x + (id === 3 ? 3.5 : 2.9), z: z + Math.cos(az) * 3.9, y: 0.158, yaw: az })
      g.city.update(g.car.pos)
      g.props.update(g.car.pos, 0.5)
      return [
        a,
        Array.from(g.props.active).filter(
          // Counters stand against the back wall, so the window follows the building.
          o => Math.abs(o.x - x) < Math.max(12, a.w / 2) && Math.abs(o.z - z) < Math.max(15, a.d / 2) && o.type === 'counter'
        ).length,
      ]
    }, id)
    assert.equal(pos[1], 3, label + JSON.stringify(pos[0]))
    await page.waitForTimeout(500)
    await snap('shop-' + label)
    const result = await page.evaluate(() => [
      game.car.pos.toArray(),
      game.car.damage,
      game.heat,
      game.stage.camera.position.toArray(),
    ])
    console.log(label, JSON.stringify(result))
    assert.ok(result[0].every(Number.isFinite) && !result[1] && !result[2])
  }
  const impacts = await page.evaluate(near => {
    const g = game
    g.restart()
    g.paused = true
    // An open restaurant whose glass front faces -z. The cafe this test first
    // used (31, 32) is now the market. The cafe at (129, 30) tossed its seated
    // guest on part 1 and on part 2; the bar at (-32, -71) did not on either,
    // and at (71, -169) part 1 itself tossed the guest in one run of two.
    const a = g.city.blocks
      .filter(b => !b.market)
      .flatMap(b => b.buildings)
      .filter(b => b.open && (b.shop === 6 || b.shop === 13 || b.shop === 1) && b.az === Math.PI)
      .sort((p, q) => Math.hypot(p.x - near[0], p.z - near[1]) - Math.hypot(q.x - near[0], q.z - near[1]))[0]
    const { x, z, d, az } = a
    const position = { x: x + 6, z: z + Math.cos(az) * (d * 0.5 + 4), yaw: az }
    g.transport(position)
    g.city.update(g.car.pos)
    g.props.update(g.car.pos, 0.5)
    g.crowd.populate(g.car)
    const visitor = g.crowd.people.find(
      p =>
        p.seat?.type === 'dining' &&
        Math.abs(p.seat.x - position.x) < 0.01 &&
        Math.abs(p.seat.z - (z - 5)) < 0.01
    )
    const hit = new Set()
    const old = g.props.onBreak
    g.props.onBreak = (it, ...args) => {
      if (it.cause) hit.add(it.type)
      old(it, ...args)
    }
    let tossed = false
    const step = n => {
      for (let j = 0; j < n; j++) {
        if (j % 5 === 0) {
          g.city.update(g.car.pos)
          g.props.update(g.car.pos, 0.05)
          g.fx.update(0.05, g.car.pos, g.city.near)
        }
        g.step()
        if (visitor?.doll) tossed = true
      }
    }
    g.car.body.setLinvel({ x: 0, y: 0, z: 22 }, true)
    g.input.gas = 1
    step(94)
    const reach = { d: a.d, shop: a.shop, carZ: +g.car.pos.z.toFixed(1), guestZ: z - 5, visitor: !!visitor }
    const bill = g.damage
    g.input.gas = 0
    g.transport({ x, z: z - 2, yaw: az })
    step(710)
    return {
      hits: [...hit],
      tossed,
      recovered: !!visitor && !visitor.doll && visitor.state !== 'recover',
      bill,
      reach,
      at: [Math.round(x), Math.round(z)],
    }
  }, (process.env.NEAR || '129,30').split(',').map(Number))
  console.log(impacts)
  assert.ok(impacts.hits.includes('glass') && impacts.hits.includes('dining') && impacts.bill > 1000)
  assert.ok(impacts.tossed && impacts.recovered)
  assert.equal(errors, 0)
} finally {
  await browser.close()
}
