import { launch, shotPath } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
  let errors = 0
  page.on('pageerror', err => {
    errors++
    console.error(err.stack?.slice(0, 700))
  })
  page.on('console', msg => {
    if (
      ['warning', 'error'].includes(msg.type()) &&
      !msg.text().includes('deprecated parameters') &&
      errors++ < 3
    )
      console.log(msg.text().slice(0, 330))
  })
  await page.goto('http://127.0.0.1:5184/')
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  const exec = async (fn, data) => {
    const a = await page.evaluate(fn, data)
    console.log(JSON.stringify(a))
    return a
  }
  const parked = await exec(() => {
    const g = game
    window.runSim = (steps, input = {}) => {
      const results = []
      const prior = g.paused
      g.paused = false
      Object.assign(g.input, { gas: 0, brake: 0, hand: false, steer: 0 }, input)
      for (let i = 0; i < steps; i++) {
        if (i % 5 === 0) {
          g.city.update(g.car.pos)
          g.props.update(g.car.pos, 0.05)
          g.fx.update(0.05, g.car.pos, g.city.near)
          g.hud.notice -= 0.05
        }
        g.step()
        if (i % 500 === 499 || i === steps - 1 || g.paused) {
          const ai = g.traffic.all
          results.push({
            sec: +g.sim.time.toFixed(2),
            heat: g.heat,
            arrest: g.arrest,
            tier: g.tier,
            air: g.car.air,
            kph: +g.car.kph.toFixed(2),
            damage: +g.car.damage.toFixed(1),
            pos: g.car.pos.toArray().map(n => n.toFixed(2)),
            cops: g.traffic.cops.length,
            wrecks: g.wrecks,
            down: ai.filter(a => a.crash).length,
            active: g.props.active.size,
            broken: g.city.props.filter(a => a.broken).length,
            still: ai.filter(o => o.speed < 0.5).length,
            neighbours: ai.filter(o => Math.hypot(o.x - g.car.pos.x, o.z - g.car.pos.z) < 48).length,
          })
          if (g.paused) break
        }
      }
      if (prior) g.paused = true
      return results
    }
    g.paused = true
    return runSim(6000).filter((v, k) => k % 3 === 2 || v.heat > 0)
  })
  assert.ok(
    parked.length === 4 && parked.every(s => s.heat === 0 && !s.arrest),
    'unattended car must not be arrested'
  )
  const density = await exec(() => {
    const g = game
    const talk = g.crowd.people.filter(p => p.partner && p.state === 'talk').length
    const result = { talk }
    for (let level of [0, 1, 2]) {
      g.quality(level)
      runSim(90)
      result[level] = [g.traffic.all.length, g.crowd.people.length]
    }
    return result
  })
  assert.ok(density.talk >= 2)
  assert.ok(density[0][0] <= 78 && density[0][1] <= 162)
  assert.ok(density[2][0] >= 140 && density[2][1] >= 350)
  await exec(() => {
    const g = game
    g.restart()
    return runSim(650, { gas: 1 })
  })
  await exec(() => {
    const g = game
    g.restart()
    g.transport({ x: 2.2, z: 33 })
    const tr = g.traffic
    const saved = tr.vehicles,
      police = tr.patrols
    for (const a of saved) tr.deactivate(a)
    for (let i = 0; i < 28; i++) g.charge(900, 'Testing', '')
    const origin = saved[0].edge.to
    const visited = new Set([origin])
    for (const n of visited) for (const e of n.out) visited.add(e.to)
    const north = [...visited].find(n => n.x === 0 && n.z === 100).out.find(e => e.d === 0)
    const south = north.to.out.find(e => e.d === 2)
    const pair = police.filter(o => !o.crash).slice(0, 2)
    tr.vehicles = tr.patrols = pair
    for (const [i, o] of pair.entries()) {
      Object.assign(o, {
        x: i ? -2.17 : 2.17,
        y: 0,
        z: i ? 24 : 42,
        dir: i ? 2 : 0,
        road: 0,
        vert: true,
        turn: null,
        plan: null,
        coastDir: 0,
        coast: null,
        offset: 2.17,
        outer: false,
        yaw: i ? Math.PI : 0,
        speed: 0,
        edge: i ? south : north,
      })
      o.q.setFromAxisAngle({ x: 0, y: 1, z: 0 }, o.yaw)
    }
    tr.arrive(g.car)
    // Start the arrest check once both officers have reached their positions.
    for (let i = 0; i < 2; i++) {
      tr.next = 0
      tr.wanted(0.01, g.car, g.tier, false)
    }
    const approach = runSim(1800)
    tr.vehicles = saved
    tr.patrols = police
    tr.arrive(g.car)
    return approach
  })
  await page.waitForTimeout(100)
  assert.ok(
    await page.evaluate(() => game.menu.index === 5 && game.traffic.cops.length >= 2),
    'expected an arrest after being surrounded'
  )
  await page.screenshot({ path: shotPath('arrest'), quality: 92 })
  const slapstick = await exec(() => {
    const g = game
    g.restart()
    // An empty road: the queue from before and the patrols that made the arrest
    // may stand between the car and the delivery worker.
    const tr = g.traffic,
      saved = tr.vehicles,
      police = tr.patrols
    for (const a of saved) tr.deactivate(a)
    tr.vehicles = tr.patrols = []
    g.transport({ x: 2.17, z: 34 })
    g.menu.close()
    g.paused = true
    const p = g.crowd.people.find(o => !o.doll && !o.seat)
    if (p.partner) g.crowd.stopTalking(p)
    Object.assign(p, {
      x: 2.17,
      z: 30,
      y: 0.11,
      vertical: true,
      line: 2.17,
      along: 30,
      dir: 1,
      mid: 50,
      role: 'pizza',
      panic: 0,
      state: 'walk',
      record: 0,
    })
    // A previous accident may still have food on the road. Count the new
    // physics objects spawned by this particular delivery worker only.
    let pizza = 0
    const toss = g.crowd.throw
    g.crowd.throw = function (person, ...args) {
      const offset = g.fx.items.length
      toss.call(this, person, ...args)
      if (person === p)
        pizza += g.fx.items.slice(offset).filter(item => item.type === 'pizza' && item.body.isValid()).length
    }
    g.car.body.setLinvel({ x: 0, y: 0, z: -13 }, true)
    runSim(40)
    g.crowd.throw = toss
    const check = { ragdoll: !!p.doll, pizza }
    runSim(750)
    const result = { ...check, after: p.state, left: !!p.doll }
    tr.vehicles = saved
    tr.patrols = police
    tr.arrive(g.car)
    return result
  })
  assert.ok(slapstick.ragdoll && slapstick.pizza === 10 && slapstick.after !== 'recover' && !slapstick.left)
  const cycle = await exec(() => {
    const g = game
    g.restart()
    const t = g.traffic
    const bike = t.vehicles.find(it => it.type === 'bike' && !it.crash && !it.lost)
    if (!bike) return {}
    // Test free rolling on a clear lane. A restart preserves queues and wrecks.
    for (const o of t.vehicles) t.deactivate(o)
    t.all = t.vehicles = [bike]
    t.patrols = []
    bike.local = true
    g.fx.clearDebris()
    Object.assign(bike, { x: 5.7, y: 0, z: 30, yaw: 0, speed: 5, crash: 0, expired: false })
    bike.q.identity()
    t.activate(bike)
    t.impact(bike, g.car, 220, g.car.pos.clone())
    runSim(72)
    const status = {
      rolling: bike.glide > 0,
      bikeLost: bike.lost,
      travel: 30 - bike.z,
      rider: !!bike.rider?.doll,
    }
    runSim(710)
    return {
      ...status,
      tipped: bike.glide === 0,
      walking: !bike.rider?.doll && bike.rider?.state !== 'recover',
    }
  })
  assert.ok(
    cycle.rolling && cycle.bikeLost && cycle.travel > 2 && cycle.rider && cycle.tipped && cycle.walking
  )
  const destruction = await exec(() => {
    const g = game
    g.restart()
    const result = []
    // Keep moving vehicles out of the test paths to individual street props.
    for (const o of g.traffic.all) g.traffic.deactivate(o)
    g.traffic.all = g.traffic.vehicles = g.traffic.patrols = []
    for (let type of [
      'hydrant',
      'post',
      'meter',
      'fruit',
      'paint',
      'glass',
      'signal',
      'scaffold',
      'counter',
      'dining',
      'shelf',
      'display',
    ]) {
      // Exercise each target with an unobstructed approach. A loose panel or
      // airborne debris from the previous test can otherwise hit it first.
      g.fx.clearDebris()
      g.crowd.resetReactions()
      for (const item of g.props.active) if (item.broken) g.props.drop(item)
      const it = g.city.props
        .filter(o => o.type === type && !o.broken && !o.market)
        .sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]
      const { x, z, yaw } = it
      const events = []
      const handler = g.props.hit
      g.props.hit = function (item, actor, j, pt) {
        if (item === it && !item.broken)
          events.push([+g.sim.time.toFixed(2), actor?.kind, actor?.type, !!actor?.cause, Math.round(j)])
        return handler.call(this, item, actor, j, pt)
      }
      g.transport({ x: x + Math.sin(yaw) * 5.5, z: z + Math.cos(yaw) * 5.5, yaw })
      g.car.body.setLinvel({ x: -Math.sin(yaw) * 17, y: 0, z: -Math.cos(yaw) * 17 }, true)
      runSim(31, { gas: 1 })
      result.push([
        type,
        it.broken,
        g.damage,
        g.fx.parts.length,
        g.fx.items.length,
        Number.isFinite(g.car.kph),
        it.cause,
        events,
      ])
      g.props.hit = handler
      g.restart()
    }
    return result
  })
  for (const row of destruction)
    assert.ok(row[1] && row[2] > 0 && row[5] && row[6], 'Failed impact: ' + JSON.stringify(row))
  const test = await exec(() => {
    const g = game
    g.restart()
    g.transport({ x: -2.2, z: 352 })
    g.sim.box(-2.2, 2, 340, 9, 4, 1)
    g.car.body.setLinvel({ x: 0, y: 0, z: -34 }, true)
    runSim(52)
    const report = {
      damage: g.car.damage,
      panels: g.fx.items.filter(a => !!a.mesh).length,
      glass: g.model.panels.frontGlass.visible,
      bumper: g.model.panels.front.visible,
    }
    g.repair()
    return {
      ...report,
      repaired: g.model.panels.frontGlass.visible && g.model.panels.front.visible && !g.car.damage,
    }
  })
  assert.ok(test.panels >= 1 && test.damage > 25 && !test.glass && !test.bumper && test.repaired)
  console.log('errors', errors)
  assert.equal(errors, 0)
} finally {
  await browser.close()
}
