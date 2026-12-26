// The last stretch of a pursuit: patrols leave their lanes, drive round what is
// in the way, stop beside the car instead of ramming it, and go back afterwards.
import { launch } from './browser.mjs'
import assert from 'node:assert/strict'
const browser = await launch()
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const errors = []
  page.on('pageerror', e => {
    errors.push(e.message)
    console.error(e.message.slice(0, 320))
  })
  await page.addInitScript(() =>
    localStorage.setItem(
      'mayhem-city-2.preferences.v1',
      JSON.stringify({ adaptive: false, sound: false, quality: 0 })
    )
  )
  await page.goto('http://127.0.0.1:5184/' + (process.env.QUERY || ''))
  await page.waitForFunction(() => window.stats?.t > 9, null, { timeout: 75000 })
  await page.evaluate(() => {
    game.paused = true
    window.advance = (seconds, watch) => {
      const g = game
      for (let i = 0; i < seconds * 100; i++) {
        if (i % 8 === 0) {
          g.city.update(g.car.pos)
          g.props.update(g.car.pos, 0.08)
          g.fx.update(0.08, g.car.pos, g.city.near)
        }
        g.step()
        if (watch?.(i / 100)) return i / 100
      }
      return null
    }
    window.stars = n => {
      for (let i = 0; i < 80 && game.tier < n; i++) game.charge(850, 'Test', '')
    }
  })

  // Nobody is staged here: units have to find their own way to places that no
  // lane leads to, and the driver never moves.
  const waits = await page.evaluate(() =>
    Object.entries({
      pavement: [12, -150, 0, 0.12],
      corner: [111, 88, 0.4, 0.12],
      avenue: [-6, -150, 0, 0],
    }).map(([name, [x, z, yaw, y]]) => {
      const g = game,
        c = g.car,
        t = g.traffic
      g.restart()
      g.menu.close()
      g.transport({ x, z, yaw, y })
      g.paused = true
      window.stars(7)
      g.input = { gas: 0, brake: 0, steer: 0, hand: true }
      let faded = 0,
        low = 0,
        heat = g.heat
      const seconds = window.advance(100, () => {
        if (t.inSight && g.heat < heat - 1e-6) faded++
        heat = g.heat
        for (const o of t.cops) low = Math.min(low, o.y)
        return g.menu.index === 5
      })
      const result = {
        name,
        seconds,
        faded,
        low,
        moved: Math.hypot(c.pos.x - x, c.pos.z - z),
        damage: c.damage,
      }
      return result
    })
  )
  console.log(waits)
  for (const w of waits) {
    assert.ok(w.seconds !== null, `${w.name}: nobody arrested a driver who never moved`)
    assert.ok(w.moved < 8, `${w.name}: the stopped car was pushed ${w.moved.toFixed(1)} m`)
    assert.equal(w.faded, 0, `${w.name}: stars faded under the eyes of a patrol`)
    assert.ok(w.low > -1, `${w.name}: a patrol left the ground`)
  }

  // One unit, one obstacle and the suspect behind it.
  const staged = await page.evaluate(() => {
    const g = game,
      t = g.traffic,
      c = g.car
    const fleet = t.vehicles
    const setup = (tier, distance, extra) => {
      g.restart()
      g.paused = true
      for (const o of t.all) t.deactivate(o)
      const cop = window.unit || (window.unit = t.patrols[0])
      const other = window.other || (window.other = fleet.find(o => o.type === 'sedan'))
      t.all = []
      t.patrols = [cop]
      t.vehicles = extra ? [cop, other] : [cop]
      g.transport({ x: 2.17, z: 22 })
      window.stars(tier)
      const lane = {
        turn: null,
        plan: null,
        pass: null,
        dir: 0,
        outer: false,
        road: 0,
        vert: true,
        offset: 2.17,
      }
      for (const [o, z] of extra
        ? [
            [cop, 22 + distance],
            [other, 22 + distance / 2],
          ]
        : [[cop, 22 + distance]]) {
        Object.assign(o, lane, { x: 2.17, z, y: 0, speed: 0, yaw: 0, coast: null, coastDir: 0, crash: 0 })
        o.q.identity()
        o.edge = street
      }
      t.arrive(c)
      t.next = 0
      return { cop, other }
    }
    // The avenue the player stands on, northbound. Taken from the running fleet: a
    // second import would be another copy of the map.
    const street = fleet
      .map(o => o.edge)
      .find(e => e.d === 0 && !e.coast && !e.fly && e.from.x === 0 && e.from.z === 100)
    if (!street) throw Error('nobody is driving on the avenue')
    const out = {}
    {
      const { cop, other } = setup(5, 36, true)
      let touched = 0,
        nearest = Infinity
      const impact = t.impact.bind(t)
      t.impact = (it, o, j, p) => {
        if (it === cop || o === cop) touched = Math.max(touched, j / 1740)
        return impact(it, o, j, p)
      }
      g.input = { gas: 0, brake: 0, steer: 0, hand: true }
      const near = window.advance(25, () => {
        other.speed = 0 // parked across the lane
        nearest = Math.min(nearest, Math.hypot(cop.x - c.pos.x, cop.z - c.pos.z))
        return nearest < 9 && Math.abs(cop.speed) < 0.5
      })
      t.impact = impact
      out.round = { near, touched, nearest, wrecked: !!cop.crash }
    }
    // Two stars: it follows. Six: it pushes.
    for (const tier of [2, 6]) {
      const { cop } = setup(tier, 26, false)
      let nearest = Infinity,
        fastest = 0
      g.input = { gas: 0.5, brake: 0, steer: 0, hand: false }
      window.advance(14, () => {
        g.lastOffence = g.sim.time
        g.input.gas = c.kph < 46 ? 0.6 : 0
        fastest = Math.max(fastest, c.kph)
        nearest = Math.min(nearest, Math.hypot(cop.x - c.pos.x, cop.z - c.pos.z))
      })
      out['tier' + tier] = { nearest, fastest, wrecked: !!cop.crash, damage: c.damage }
    }
    // No mechanic and no way out through the keys while a patrol is watching.
    {
      setup(5, 26, false)
      g.input = { gas: 0, brake: 0, steer: 0, hand: true }
      window.advance(1)
      const press = () => {
        c.damage = 40
        g.paused = false // the keys are dead in a paused game
        const { x, z } = c.pos
        g.action('KeyR')
        const repaired = c.damage < 40
        g.action('KeyF')
        const moved = Math.hypot(g.car.body.translation().x - x, g.car.body.translation().z - z) > 0.01
        g.paused = true
        return { repaired, moved }
      }
      const seen = t.inSight
      out.watched = { seen, ...press() }
      // Nobody comes for a driver who has been stuck for long.
      g.stranded = 20
      g.arrest = 0
      out.forgotten = press()
      t.inSight = false
      g.stranded = 0
      g.arrest = 0
      out.hidden = press()
    }
    // Out of sight for good: the unit goes back to the lanes.
    {
      const { cop } = setup(5, 26, false)
      g.input = { gas: 0, brake: 0, steer: 0, hand: true }
      window.advance(5, () => cop.hunt === 'chase')
      const began = cop.hunt
      t.standDown()
      const back = window.advance(16, () => !cop.hunt)
      out.back = { began, back, y: cop.y, off: Math.abs(Math.abs(cop.x) - 2.17) }
    }
    return out
  })
  console.log(staged)
  assert.ok(staged.round?.near !== null && !staged.round.wrecked, 'a unit must drive round a standing car')
  assert.ok(staged.round.touched < 3, 'and must not ram its way through')
  assert.ok(staged.tier2.nearest > 6, 'two stars: the patrol keeps its distance')
  assert.ok(staged.tier6.nearest < 6, 'six stars: the patrol closes in')
  assert.ok(staged.tier6.fastest < 66, 'a push must not turn into a tow')
  assert.deepEqual(
    staged.watched,
    { seen: true, repaired: false, moved: false },
    'no repair or recovery in plain sight'
  )
  assert.ok(staged.hidden.repaired, 'out of sight the mechanic is back')
  assert.ok(staged.forgotten.repaired, 'a stranded driver must not be locked in')
  assert.equal(staged.back.began, 'chase')
  assert.ok(staged.back.back !== null, 'a released unit must return to its lane')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
